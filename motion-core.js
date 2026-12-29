// Pure head-look and two-hand locomotion. All input is locally estimated pose data.
import {clamp,damp,deadzone} from './tracking-core.js?v=0.3.6';
const valid=p=>p&&Number.isFinite(p.x+p.y)&&(p.visibility??1)>=.42&&(p.presence??1)>=.42;
const mid=(a,b)=>({x:(a.x+b.x)*.5,y:(a.y+b.y)*.5});
export function headSignal(eyes,nose,aspect=4/3){
 if(!Array.isArray(eyes)||eyes.length!==2||!eyes.every(valid)||!valid(nose))return null;
 const [a,b]=eyes.slice().sort((a,b)=>a.x-b.x),dx=(b.x-a.x)*aspect,dy=b.y-a.y;
 const span=Math.hypot(dx,dy);if(span<.022||Math.abs(dx)<span*.5)return null;
 const c=mid(a,b),nx=(nose.x-c.x)*aspect,ny=nose.y-c.y;
 // Project onto the eye axis and its perpendicular. This removes head roll and image translation.
 return {yaw:clamp((nx*dx+ny*dy)/(span*span),-.9,.9),pitch:clamp((-nx*dy+ny*dx)/(span*span),-.5,1.5)};
}
export function faceHeadSignal(points,aspect){return points?.length>=3?headSignal([points[0],points[1]],points[2],aspect):null;}
export function poseHeadSignal(points,aspect){return points?.length>=6?headSignal([points[2],points[5]],points[0],aspect):null;}
export function createHeadControl(){return {face:null,pose:null};}
export function updateHeadControl(state,source,signal,stamp,received=stamp){
 if(!Number.isFinite(stamp)||!Number.isFinite(received))return;
 const old=state[source];if(old&&stamp<=old.stamp)return;
 if(!signal||!Number.isFinite(signal.yaw+signal.pitch)||received-stamp>550){
  if(old)state[source]={...old,stamp,valid:false};return;
 }
 const dt=old?clamp((stamp-old.stamp)/1000,.012,.35):.1;
 const filtered=old?.valid?{yaw:damp(old.filtered.yaw,signal.yaw,dt,18),pitch:damp(old.filtered.pitch,signal.pitch,dt,16)}:{...signal};
 const baseline=old?.baseline||{...filtered};
 // Compensate tiny neutral drift, never recenter an intended turn.
 if(old?.valid&&Math.abs(filtered.yaw-baseline.yaw)<.037&&Math.abs(filtered.pitch-baseline.pitch)<.04){
  baseline.yaw=damp(baseline.yaw,filtered.yaw,dt,.28);baseline.pitch=damp(baseline.pitch,filtered.pitch,dt,.28);
 }
 state[source]={filtered,baseline,stamp,received,valid:true};
}
const fresh=(r,now)=>r?.valid&&now-r.received<430&&now-r.stamp<650;
export function calibrateHead(state,now){
 let n=0;for(const source of ['face','pose']){const r=state[source];if(fresh(r,now)){r.baseline={...r.filtered};n++;}else if(r)state[source]=null;}
 return n;
}
export function getHeadControl(state,now,sensitivity=.85){
 const source=fresh(state.face,now)?'face':fresh(state.pose,now)?'pose':null;
 if(!source)return {yaw:0,pitch:0,source:null};
 const {filtered:f,baseline:b}=state[source],g=clamp(sensitivity,.35,1.6);
 const x=deadzone(f.yaw-b.yaw,.045),y=deadzone(b.pitch-f.pitch,.055);
 const yaw=clamp(x*1.95*g,-.65,.65),pitch=clamp(y*.88*g,-.28,.28);
 return {yaw:yaw===0?0:yaw,pitch:pitch===0?0:pitch,source};
}

export function createDualPush(){return {source:null,history:[],last:-Infinity,received:-Infinity,speed:0,until:-Infinity,armed:true,peak:null,count:0};}
function clearWalk(s,keepCount=true){
 const count=keepCount?s.count:0;Object.assign(s,createDualPush(),{count});
}
export function cancelDualPush(s){clearWalk(s);}
const usable=p=>p&&Number.isFinite(p.z+p.y+p.x)&&!p.held&&p.open!==false;
export function updateDualPush(s,source,pair,stamp,received=stamp){
 if(!Number.isFinite(stamp)||!Number.isFinite(received))return false;
 if(source===s.source&&stamp<=s.last)return false;
 // Hands must be visibly separate and free. A clap, grab, missing hand, or delayed sample cannot move the player.
 if(!pair||pair.length!==2||!pair.every(usable)||Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y)<.13||received-stamp>520){clearWalk(s);return false;}
 if(s.source!==source||stamp-s.last>650){clearWalk(s);s.source=source;}
 s.last=stamp;s.received=received;
 const current=pair.map(p=>({x:p.x,y:p.y,z:p.z}));
 const previous=s.history.at(-1);s.history=s.history.filter(v=>stamp-v.t<=480);
 if(!s.armed&&s.peak){
  s.peak=s.peak.map((v,i)=>Math.max(v,current[i].z));
  if(s.peak.every((v,i)=>v-current[i].z>.060)){
   // Moving the hands out again is a re-arm, never a second movement command.
   s.armed=true;s.peak=null;s.speed=0;s.until=-Infinity;s.history=[];
  }
 }
 let best=0;
 if(s.armed){
  for(const h of s.history){
   const dt=(stamp-h.t)/1000;if(dt<.045||dt>.48)continue;
   const back=current.map((p,i)=>p.z-h.p[i].z);
   const down=current.map((p,i)=>clamp(h.p[i].y-p.y,0,.2));
   const strength=Math.min(...back.map((v,i)=>v+.32*down[i]));
   // Both hands really moved backward. Downward motion can help, but cannot trigger alone.
   if(Math.min(...back)>=.050&&strength>=.082&&strength/dt>.18)best=Math.max(best,strength/dt);
  }
 }
 s.history.push({t:stamp,p:current});
 if(best>0){
  s.armed=false;s.peak=current.map(p=>p.z);s.count++;s.speed=clamp(1.20+best*.95,1.25,2.35);s.until=received+490;return true;
 }
 // Don't coast against a coordinated forward return before rearming.
 if(previous&&stamp-previous.t<360&&current.every((p,i)=>previous.p[i].z-p.z>.035)){s.speed=0;s.until=-Infinity;}
 return false;
}
export function dualPushSpeed(s,now){
 if(now-s.received>520||now>=s.until||!s.speed)return 0;
 return s.speed*clamp((s.until-now)/140,0,1);
}
