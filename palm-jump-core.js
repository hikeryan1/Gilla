// A virtual jump is a two-wrist gesture, not physical jumping.  Independent
// wrist histories tolerate brief occlusion and asynchronous AI observations.
export const JUMP_HIGH=.16,JUMP_HOLD=150,JUMP_DROP=.16;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const valid=p=>p?.open&&!p.blocked&&Number.isFinite(p.height+p.x);
const wrist=()=>({last:null,seen:-Infinity,stamp:-Infinity,highAt:-Infinity,highSince:-Infinity,highPeak:null,peak:null,downAt:-Infinity,fall:0,space:null});
export function createPalmJump(){return {lastStamp:-Infinity,hands:[wrist(),wrist()],armedAt:-Infinity,armed:false,descending:false,pending:-Infinity,usedAt:-Infinity,velocity:0,needsLift:false,rearmLow:[null,null]};}
export function resetPalmJump(s){Object.assign(s,createPalmJump());}
function clearArm(s){s.armed=false;s.descending=false;s.armedAt=-Infinity;s.hands=[wrist(),wrist()];}
export function confirmPalmJump(s,now){
 s.rearmLow=s.hands.map((h,i)=>h.last?.height??s.rearmLow[i]??null);
 s.needsLift=true;clearArm(s);s.pending=-Infinity;s.usedAt=now;
}
export function updatePalmJump(s,pair,stamp,now=stamp){
 if(!Number.isFinite(stamp)||stamp<=s.lastStamp)return false;
 s.lastStamp=stamp;
 if(now-stamp>300){clearArm(s);return false;}
 // A known grab/point or a closed hand cancels the gesture immediately.
 if(pair?.some(p=>p?.blocked)){clearArm(s);return false;}
 if(now-s.usedAt<450){
  if(s.needsLift)for(let i=0;i<2;i++)if(valid(pair?.[i]))s.rearmLow[i]=Math.min(s.rearmLow[i]??pair[i].height,pair[i].height);
  return false;
 }
 for(let i=0;i<2;i++){
  const p=pair?.[i],h=s.hands[i];
  if(!valid(p))continue;
  if(h.space!==null&&h.space!==p.space){clearArm(s);return updateNewSpace(s,pair,stamp,now);}
  const previous=h.last,dt=(stamp-h.stamp)/1000;
  if(dt>.38){h.highAt=h.highSince=-Infinity;h.highPeak=null;h.peak=null;h.downAt=-Infinity;h.fall=0;}
  const y=p.height;h.space=p.space;h.seen=now;h.stamp=stamp;h.last={...p};
  // Jump must be deliberately armed above shoulder level. A chest-level
  // rowing stroke, even with both hands, can never reserve a jump.
  if(y>=JUMP_HIGH){
   if(!Number.isFinite(h.highSince))h.highSince=now;
   h.highPeak=Math.max(h.highPeak??y,y);
   h.highAt=now;
  }else if(!s.armed){h.highSince=-Infinity;h.highPeak=null;h.highAt=-Infinity;}
  if(s.armed){
   if(h.peak===null)h.peak=h.highPeak??y;
   h.peak=Math.max(h.peak,y);
   h.fall=Math.max(0,h.peak-y);
   if(previous&&previous.height-y>.008&&dt>.003)h.downAt=now;
   // Accept a clearly observed excursion even when a fast motion falls
   // between frames; an absent wrist alone never creates a jump.
   if(previous&&h.fall>.075&&previous.height>y+.004)h.downAt=now;
  }
 }
 const [a,b]=s.hands;
 if(s.hands.some(h=>now-h.seen>240)){if(s.armed)clearArm(s);return false;}
 const distinct=a.last&&b.last&&Math.abs(a.last.x-b.last.x)>.075;
 if(!s.armed){
  if(s.needsLift){
   for(let i=0;i<2;i++)if(s.hands[i].last)s.rearmLow[i]=Math.min(s.rearmLow[i]??s.hands[i].last.height,s.hands[i].last.height);
   if(!s.hands.every((h,i)=>h.last&&h.last.height-(s.rearmLow[i]??h.last.height)>=.050))return false;
   s.needsLift=false;
  }
  if(distinct&&a.last.space===b.last.space&&s.hands.every(h=>now-h.highAt<150&&now-h.highSince>=JUMP_HOLD&&h.last.height>=JUMP_HIGH)){
   s.armed=true;s.armedAt=now;
   for(const h of s.hands){h.peak=h.highPeak??h.last.height;h.fall=Math.max(0,h.peak-h.last.height);}
  }
  return false;
 }
 // A long high hold remains armed, rather than timing out before the push.
 if(s.hands.every(h=>h.last.height>=JUMP_HIGH&&h.fall<.035)){s.armedAt=now;}
 if(now-s.armedAt>2200){clearArm(s);return false;}
 const drops=s.hands.map(h=>h.fall),recentDown=s.hands.map(h=>now-h.downAt<350);
 s.descending=drops.some((d,i)=>d>.04&&recentDown[i]);
 if(distinct&&drops.every(d=>d>=JUMP_DROP)&&recentDown.every(Boolean)){
  s.velocity=clamp(4.5+Math.min(...drops)*.45,4.5,5.0);
  s.pending=now;s.usedAt=now;s.rearmLow=s.hands.map(h=>h.last.height);s.needsLift=true;clearArm(s);return true;
 }
 // Reserve the motion once the first wrist is lowering, so backward palm
 // travel is not accidentally generated alongside the jump preparation.
 return s.descending;
}
function updateNewSpace(s,pair,stamp,now){
 s.lastStamp=stamp-.001;return updatePalmJump(s,pair,stamp,now);
}
export function consumePalmJump(s,now,canJump=true){
 if(now-s.pending>320){s.pending=-Infinity;return 0;}
 if(!canJump)return 0;
 const v=s.velocity;s.pending=-Infinity;return v;
}
export function palmJumpDescending(s,now){return now-s.lastStamp<250&&(s.descending||now-s.pending<320);}
export function palmJumpLabel(s,now){return now-s.usedAt<650?'Jump detected':s.armed&&now-s.lastStamp<300?'Ready · lower both hands':'Raise both hands above shoulders';}
// Independent body-landmark pathway, with confidence checks. The raw pose
// wrist and shoulder coordinates do not wait for the smoothed arm renderer.
export function poseJumpPair(points,aspect=4/3,blocked=[false,false]){
 const good=(p,threshold)=>p&&Number.isFinite(p.x+p.y)&&Math.min(p.visibility??1,p.presence??1)>=threshold&&p.x>-.02&&p.x<1.02&&p.y>-.02&&p.y<1.02;
 const a=points?.[11],b=points?.[12];if(!good(a,.44)||!good(b,.44))return [null,null];
 const span=Math.hypot((a.x-b.x)*aspect,a.y-b.y);if(span<.035)return [null,null];
 const x=(a.x+b.x)*.5,y=(a.y+b.y)*.5;
 return [0,1].map(i=>{
  const p=points?.[15+i];if(blocked[i])return {blocked:true};if(!good(p,.38))return null;
  return {x:(x-p.x)*aspect*.74/span,height:(y-p.y)/span,space:'pose',open:true,blocked:false};
 });
}
