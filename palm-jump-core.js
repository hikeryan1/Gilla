// Virtual jump from two raised, open hands and a short downward movement.
// Feet stay still; a software impulse produces the actual jump.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const valid=p=>p?.open&&!p.blocked&&Number.isFinite(p.height+p.x);
export function createPalmJump(){return {lastStamp:-Infinity,space:null,peak:null,last:null,armedAt:-Infinity,down:[-Infinity,-Infinity],pending:-Infinity,usedAt:-Infinity,velocity:0};}
export function resetPalmJump(s){Object.assign(s,createPalmJump());}
const clearArm=s=>{s.peak=null;s.last=null;s.armedAt=-Infinity;s.down=[-Infinity,-Infinity];};
export function updatePalmJump(s,pair,stamp,now=stamp){
 if(!Number.isFinite(stamp)||stamp<=s.lastStamp)return false;
 const dt=(stamp-s.lastStamp)/1000;s.lastStamp=stamp;
 const [a,b]=pair||[],good=valid(a)&&valid(b)&&a.space===b.space&&Math.abs(a.x-b.x)>.16;
 if(!good||now-stamp>300){clearArm(s);s.pending=-Infinity;return false;}
 const space=a.space,heights=[a.height,b.height];
 if(space!==s.space||dt>.28){clearArm(s);s.space=space;}
 if(now-s.usedAt<450)return false;
 // Raising hands to about shoulder height is enough. No overhead reach.
 const high=heights.every(y=>y>=-.10);
 if(!s.peak){
  if(high){s.peak=heights.slice();s.last=heights.slice();s.armedAt=now;}
  return false;
 }
 if(now-s.armedAt>1600){clearArm(s);if(high){s.peak=heights.slice();s.last=heights.slice();s.armedAt=now;}return false;}
 const delta=heights.map((h,i)=>s.last[i]-h);
 const fall=heights.map((h,i)=>s.peak[i]-h);
 for(let i=0;i<2;i++){
  s.peak[i]=Math.max(s.peak[i],heights[i]);
  if(delta[i]>.012&&delta[i]/Math.max(.012,dt)>.12)s.down[i]=now;
 }
 s.last=heights.slice();
 const bothMoving=s.down.every(t=>now-t<220);
 const reserved=bothMoving&&fall.every(y=>y>.025);
 if(bothMoving&&fall.every(y=>y>.115)){
  s.velocity=clamp(4.3+Math.min(...fall)*.7,4.3,4.9);
  s.pending=now;s.usedAt=now;clearArm(s);return true;
 }
 return reserved;
}
export function consumePalmJump(s,now){
 const v=now-s.pending<250?s.velocity:0;s.pending=-Infinity;return v;
}
export function palmJumpLabel(s,now){return now-s.usedAt<350?'Jump detected':s.peak&&now-s.lastStamp<250?'Jump ready · lower both palms':'Raise both hands to jump';}
