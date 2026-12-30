// One intent controller for asynchronous hand and body AI. The phone only
// supplies landmarks; no physical jumping, wall contact or walking is needed.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const LOW=-.10,HIGH=.26,HOLD=240,DROP=.29;
const FRESH=215;
const wrist=()=>({last:null,seen:-Infinity,phase:'idle',progress:0,credited:0,returnAmount:0,lastDrive:-Infinity,contact:0,lowSince:-Infinity,settle:false});
const jump=()=>({phase:'idle',since:-Infinity,anchor:null,readyAt:-Infinity,firstDrop:-Infinity,queued:-Infinity,usedAt:-Infinity,settleUntil:-Infinity,lowAt:null});
export function createMotionController({walkingOnly=false}={}){
 return {walkingOnly,sources:{hand:[null,null],pose:[null,null]},sourceStamp:{hand:-Infinity,pose:-Infinity},hands:[wrist(),wrist()],jump:jump(),count:0,serial:0,totalEarned:0,pending:0,speed:0,targetSpeed:0,lastStroke:-Infinity,lastPacket:-Infinity,lastObservation:-Infinity,lastSide:null,mask:0,readyMask:0,sourcesUsed:[null,null]};
}
export function stopMotion(s){s.pending=s.speed=s.targetSpeed=0;}
export function resetMotion(s){const count=s.count,serial=s.serial,totalEarned=s.totalEarned;Object.assign(s,createMotionController({walkingOnly:s.walkingOnly}));s.count=count;s.serial=serial;s.totalEarned=totalEarned;}
const valid=p=>p&&Number.isFinite(p.x+p.height+p.depth);
function fresh(p,now,max=FRESH){return valid(p)&&now-p.arrival<=max&&now-p.stamp<=360;}
function resetWrist(h,settle=false){const contact=h.contact;Object.assign(h,wrist(),{settle,contact});}
function stopStrokes(s,settle=false){stopMotion(s);s.mask=s.readyMask=0;for(const h of s.hands)resetWrist(h,settle);}
function choose(s,i,now){
 const h=s.sources.hand[i],p=s.sources.pose[i];
 // A recent actual hand has priority. A pose packet cannot override a
 // visible low hand with its own high reading or count the same stroke twice.
 if(fresh(h,now,s.walkingOnly?105:185))return h;
 if(fresh(p,now))return p;
 if(fresh(h,now))return h;
 return null;
}
const blocked=(p,options,i)=>!!(p?.blocked||options.blocked?.[i]||options.steer===i||options.candidate===i);
function distinct(a,b){return Math.abs(a.x-b.x)>.18;}
function readyForJump(pair,options){
 return pair.every((p,i)=>valid(p)&&p.calibrated&&!blocked(p,options,i))&&distinct(...pair);
}
function settleJump(s,now){
 s.jump.phase='settle';s.jump.since=now;s.jump.settleUntil=now+160;s.jump.anchor=null;s.jump.firstDrop=-Infinity;s.jump.lowAt=null;
 stopStrokes(s,true);
}
function updateJump(s,pair,now,options){
 const j=s.jump;
 if(options.airborne){
  if(j.phase!=='settle')settleJump(s,now);
  j.settleUntil=Math.max(j.settleUntil,now+100);return true;
 }
 if(j.phase==='settle'){
  // Do not turn the remainder of a high-hand drop into a forward stroke.
  // A new deliberate low gesture or a new high preparation is required.
  if(now<j.settleUntil)return true;
  if(Math.abs(now-j.queued)<320)return true;
  Object.assign(j,jump(),{usedAt:j.usedAt,queued:j.queued});
 }
 const eligible=readyForJump(pair,options);
 const high=eligible&&pair.every(p=>p.height>=HIGH);
 if(j.phase==='idle'){
  if(high&&now-j.usedAt>650){
   j.phase='arming';j.since=now;j.anchor=pair.map(p=>({...p}));stopStrokes(s,true);return true;
  }
  return false;
 }
 if(!eligible){
  // Brief occlusion is not a gesture. Keep the explicit lock briefly but
  // abandon a stale or intentionally blocked pose rather than guessing.
  if(pair.some((p,i)=>blocked(p,options,i))||now-j.since>800){settleJump(s,now);}
  return true;
 }
 if(j.phase==='arming'){
  if(!high){settleJump(s,now);return true;}
  // The two wrists must pause above the shoulders, not merely pass through.
  if(pair.some((p,i)=>Math.abs(p.height-j.anchor[i].height)>.11||Math.abs(p.x-j.anchor[i].x)>.15)){
   j.since=now;j.anchor=pair.map(p=>({...p}));
  }
  if(now-j.since>=HOLD&&pair.every((p,i)=>p.stamp-j.anchor[i].stamp>=HOLD-80)){
   j.phase='ready';j.readyAt=now;j.anchor=pair.map(p=>({...p}));j.firstDrop=-Infinity;
  }
  return true;
 }
 if(j.phase==='ready'||j.phase==='drop'){
  if(now-j.readyAt>1800){settleJump(s,now);return true;}
  const drops=pair.map((p,i)=>j.anchor[i].height-p.height);
  const side=pair.map((p,i)=>Math.abs(p.x-j.anchor[i].x));
  // A large lateral swipe (including a clap) or a backward-only movement
  // is not a jump; both wrists must actually descend.
  if(side.some(x=>x>.32)||!distinct(...pair)){settleJump(s,now);return true;}
  if(high&&drops.every(d=>Math.abs(d)<.08)){j.readyAt=now;j.anchor=pair.map(p=>({...p}));return true;}
  if(drops.some(d=>d>.065)&&j.phase==='ready'){j.phase='drop';j.firstDrop=now;}
  if(j.phase==='drop'&&now-j.firstDrop>520){settleJump(s,now);return true;}
  if(j.phase==='drop'&&drops.every(d=>d>=DROP)){
   // Require actual new observations of each wrist after arming.
   if(pair.every((p,i)=>p.stamp>j.anchor[i].stamp+10)){
    j.queued=now;j.usedAt=now;settleJump(s,now);
   }
  }
  return true;
 }
 return false;
}
function updateStroke(s,h,p,i,now,options){
 const low=s.walkingOnly?.08:LOW;
 if(!p||blocked(p,options,i)||p.height>low){
  if(p?.height>low)resetWrist(h,p.height>.12);
  else if(blocked(p,options,i)||now-h.seen>FRESH)resetWrist(h,true);
  return null;
 }
 s.readyMask|=1<<i;h.seen=now;
 if(h.last&&h.last.source===p.source&&p.stamp<=h.last.stamp)return null;
 const previous=h.last;h.last=p;
 if(!previous||previous.source!==p.source||p.space!==previous.space||p.stamp-previous.stamp>(s.walkingOnly?310:260)||p.stamp<=previous.stamp){
  // Source changes establish a new baseline. Never convert the difference
  // between two AI models' coordinate systems into movement.
  h.progress=h.credited=h.returnAmount=0;h.phase='ready';h.lowSince=now;return null;
 }
 if(h.settle){
  if(now-h.lowSince<(s.walkingOnly?80:110))return null;
  h.settle=false;
 }
 const dt=(p.stamp-previous.stamp)/1000;
 if(dt<.007)return null;
 const dx=p.x-previous.x,down=previous.height-p.height,back=p.depth-previous.depth;
 if(Math.abs(dx)>.65||Math.abs(down)>.75||Math.abs(back)>.80){h.phase='ready';h.progress=h.credited=h.returnAmount=0;return null;}
 // Complementary body depth, only once per newly observed pose packet.
 const poseNew=Number.isFinite(p.poseDepth+previous.poseDepth)&&p.poseStamp>previous.poseStamp;
 const bodyBack=poseNew?p.poseDepth-previous.poseDepth:0;
 const side=Math.abs(dx);
 // Return the hand up/forward to reset the next stroke. Upward recovery
 // takes precedence, even if pose projection shifts apparent palm size.
 if(down<(s.walkingOnly?-.012:-.016)||back<(s.walkingOnly?-.006:-.020)&&bodyBack<.012&&down<.020){
  h.returnAmount+=Math.max(-down*.8,-back,-bodyBack,0);
  h.progress=Math.max(0,h.progress-Math.max(-down*.65,-back,0));
  if(h.returnAmount>(s.walkingOnly?.026:.033)){h.phase='ready';h.progress=h.credited=0;h.lastDrive=-Infinity;}
  return null;
 }
 // A sideways move or clap supplies no forward momentum.
 if(side>Math.max(.025,Math.abs(down)*1.5,Math.max(back,bodyBack)*1.8))return null;
 const palmBack=back>.004&&back>side*.55?back:0;
 const bodyMove=bodyBack>.006&&bodyBack>side*.45?bodyBack:0;
 const depthTravel=Math.max(palmBack,bodyMove);
 // Downward movement is a secondary cue, in the low body band only.
 // Walking accepts relaxed chest-to-waist strokes, but a raised-hand
 // drop, clap, or mere change of palm angle must not generate propulsion.
 const vertical=s.walkingOnly
  ?(p.height<-.18&&previous.height<-.12&&down>.012&&down>side*.85&&(p.horizontal===true||depthTravel>.004||p.source==='pose'&&back>.006)?down*.42:0)
  :(p.height<-.17&&down>.009&&down>side*.65?down*.64:0);
 const advance=Math.max(depthTravel,vertical);
 if(s.walkingOnly&&h.phase!=='drive'&&back<-.003&&bodyBack<=.003)h.progress=Math.max(0,h.progress+back);
 if(advance<(s.walkingOnly?.005:.004)||advance/dt<(s.walkingOnly?.06:.07)){
  if(now-h.lastDrive>200&&h.phase==='drive')h.phase='wait';
  if(h.phase==='ready'&&now-h.lastDrive>250)h.progress=Math.max(0,h.progress-.005);
  return null;
 }
 if(h.phase==='wait')return null;
 h.returnAmount=0;h.progress+=advance;
 if(h.phase!=='drive'&&h.progress<(s.walkingOnly?.016:.022))return null;
 if(h.phase!=='drive'){
  h.phase='drive';h.contact=++s.serial;s.count++;
 }
 const distance=clamp(h.progress-h.credited,0,.26);h.credited=h.progress;
 h.lastDrive=now;s.mask|=1<<i;
 return {i,distance,velocity:advance/dt};
}
export function updateMotionController(s,source,pair,stamp,now=stamp,options={}){
 if(!['hand','pose'].includes(source)||!Number.isFinite(stamp)||stamp<=s.sourceStamp[source]||now-stamp>350)return;
 s.sourceStamp[source]=stamp;s.lastPacket=now;
 // Missing packets don't overwrite the last reliable observation immediately.
 for(let i=0;i<2;i++){
  const p=pair?.[i];if(valid(p)){s.sources[source][i]={...p,stamp,arrival:now,source};s.lastObservation=now;}
  else if(p?.blocked)s.sources[source][i]=null;
 }
 const fused=[0,1].map(i=>choose(s,i,now));s.sourcesUsed=fused.map(p=>p?.source??null);s.mask=s.readyMask=0;
 if(!s.walkingOnly&&updateJump(s,fused,now,options)){return;}
 if(options.move===false){stopStrokes(s);return;}
 const strokes=fused.map((p,i)=>updateStroke(s,s.hands[i],p,i,now,options)).filter(Boolean);
 if(!strokes.length)return;
 const gain=clamp(options.gain??1.8,.2,4);
 let earned=0,rate=0;
 for(const c of strokes){earned+=c.distance*(s.walkingOnly?3.4:3.8)*gain;rate+=clamp(c.velocity,.08,3.5)*(s.walkingOnly?3.5:4.4)*Math.sqrt(gain);}
 const before=s.pending;
 s.pending=clamp(s.pending+earned,0,s.walkingOnly?Math.min(2.6,gain*1.5):Math.min(4.2,gain*1.8));s.totalEarned+=Math.max(0,s.pending-before);
 s.targetSpeed=clamp(Math.max(s.targetSpeed,rate),.2,s.walkingOnly?6.2:9.2);
 s.lastSide=strokes.length===2?'both':strokes[0].i;s.lastStroke=now;
}
export function consumeMotion(s,now,dt){
 const d=clamp(dt,0,.075);
 if(s.walkingOnly){
  // Spend only measured, earned travel. Start promptly, flow between
  // alternating strokes, and brake on still hands or tracking loss.
  if(now-s.lastObservation>245||now-s.lastStroke>520||s.pending<.001){stopMotion(s);return 0;}
  const target=Math.min(6.2,Math.sqrt(s.pending*30),Math.max(.22,s.targetSpeed,s.pending*5.8));
  s.speed+=(target-s.speed)*(1-Math.exp(-d*(target>s.speed?38:23)));
  const moved=Math.min(s.pending,s.speed*d);
  s.pending-=moved;s.targetSpeed*=Math.exp(-d*4.2);
  if(s.pending<.002){const total=moved+s.pending;stopMotion(s);return total;}
  return moved;
 }
 if(s.jump.phase!=='idle'||now-s.lastObservation>320||now-s.lastStroke>900||s.pending<.001){stopMotion(s);return 0;}
 // Continuous acceleration and braking from earned displacement. The
 // recovery stroke adds no travel, but the existing virtual momentum glides.
 const target=Math.min(9.2,Math.sqrt(s.pending*18),Math.max(s.targetSpeed,s.pending*4.5,.16));
 s.speed+=(target-s.speed)*(1-Math.exp(-d*(target>s.speed?20:12)));
 const moved=Math.min(s.pending,s.speed*d);
 s.pending-=moved;s.targetSpeed*=Math.exp(-d*2.6);
 if(s.pending<.002){const total=moved+s.pending;stopMotion(s);return total;}
 return moved;
}
export function consumeMotionJump(s,now,canJump){
 if(s.walkingOnly)return 0;
 if(now-s.jump.queued>350){s.jump.queued=-Infinity;return 0;}
 if(!canJump)return 0;
 s.jump.queued=-Infinity;s.jump.usedAt=now;return 4.5;
}
export function markVirtualJump(s,now){if(s.walkingOnly)return;s.jump.queued=-Infinity;s.jump.usedAt=now;settleJump(s,now);}
export function contactMask(s,now){return s.jump.phase==='idle'?s.hands.reduce((m,h,i)=>m|(h.phase==='drive'&&now-h.lastDrive<175&&now-h.seen<FRESH?1<<i:0),0):0;}
export function motionLabel(s,now){
 if(s.jump.phase!=='idle')return 'Jump reserved · movement paused';
 if(now-s.lastObservation>320)return 'Waiting for tracking';
 if(s.speed>.10||s.pending>.025)return (s.lastSide==='both'?'Both hands':s.lastSide===0?'L hand':'R hand')+' · '+s.speed.toFixed(1)+' m/s · '+s.count+' pushes';
 if(!s.readyMask)return s.walkingOnly?'Show relaxed hands below shoulders':'Lower palms below shoulders';
 return (s.readyMask===3?'Both hands ready':s.readyMask===1?'L hand ready':'R hand ready')+' · '+s.count+' pushes';
}
export function jumpLabel(s,now){
 const j=s.jump;
 if(now-j.usedAt<600)return 'Jump detected';
 if(j.phase==='arming')return 'Hold both hands high';
 if(j.phase==='ready'||j.phase==='drop')return 'Ready · lower both hands';
 if(j.phase==='settle')return 'Return hands to rest';
 return 'Both hands above shoulders · pause';
}
