// Pure head-look and two-hand locomotion. All input is locally estimated pose data.
import {clamp,damp,deadzone} from './tracking-core.js?v=0.7.9';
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
// Dense facial landmarks provide a 3D face-plane orientation even if the
// optional canonical transform is unavailable. Raw webcam x increases toward
// the user's left, matching positive Three.js yaw.
export function meshHeadSignal(points,aspect=4/3,matrix=null){
 if(!points||points.length<468)return null;
 const row=matrix?.data;
 if(row?.length===16&&Array.from(row).every(Number.isFinite)){
  // MediaPipe transforms are affine; accept either matrix serialization order.
  const r=Math.abs(row[12])+Math.abs(row[13])+Math.abs(row[14]),c=Math.abs(row[3])+Math.abs(row[7])+Math.abs(row[11]);
  const columnMajor=r>c;
  const x=columnMajor?row[8]:row[2],y=columnMajor?row[9]:row[6],z=row[10],length=Math.hypot(x,y,z);
  if(length>.4&&length<2.5&&z>0.15)return {yaw:Math.atan2(x,z),pitch:-Math.atan2(y,Math.hypot(x,z))};
 }
 const axes=[[234,454],[33,263],[127,356],[132,361]];
 const yaw=[];
 for(const [i,j] of axes){
  const a=points[i],b=points[j];
  if(!valid(a)||!valid(b)||!Number.isFinite(a.z+b.z))continue;
  const dx=b.x-a.x,dy=(b.y-a.y)/aspect,dz=b.z-a.z;
  if(Math.hypot(dx,dy)>.035&&dx>0)yaw.push(Math.atan2(dz,Math.hypot(dx,dy)));
 }
 if(yaw.length<2)return null;
 yaw.sort((a,b)=>a-b);
 const up=points[10],down=points[152];
 if(!valid(up)||!valid(down)||!Number.isFinite(up.z+down.z))return null;
 return {yaw:(yaw[(yaw.length-1)>>1]+yaw[yaw.length>>1])/2,pitch:-Math.atan2(up.z-down.z,Math.hypot((up.x-down.x),(up.y-down.y)/aspect))};
}
// Wait for a stable, forward-facing sample window before enabling automatic
// steering. Keep the established neutral during intentional turns or occlusion.
const HEAD_SOURCES=['mesh','face','pose'];
export function createHeadControl(auto=false){return {auto,mesh:null,face:null,pose:null};}
const fresh=(r,now)=>r?.valid&&now-r.received<430&&now-r.stamp<650;
const ready=(r,now)=>fresh(r,now)&&!!r.baseline;
function neutralCandidate(state,source,signal,filtered,stamp,received,old){
 const yawLimit=source==='mesh'?.24:.17;
 if(Math.abs(signal.yaw)>yawLimit)return null;
 // A new detector must not set its neutral during a deliberate turn recognized
 // by a previously calibrated detector.
 const reference=HEAD_SOURCES.find(s=>s!==source&&ready(state[s],received));
 if(reference){
  const r=state[reference],mesh=reference==='mesh';
  if(Math.abs(r.filtered.yaw-r.baseline.yaw)>(mesh?.085:.055)||Math.abs(r.filtered.pitch-r.baseline.pitch)>.11)return null;
 }
 const c=old?.candidate;
 const tolerance=source==='mesh'?.065:.045;
 if(!c||!old.valid||stamp-old.stamp>500||Math.abs(signal.yaw-c.anchor.yaw)>tolerance||Math.abs(signal.pitch-c.anchor.pitch)>.085){
  return {anchor:{...signal},since:stamp,sumYaw:filtered.yaw,sumPitch:filtered.pitch,count:1};
 }
 return {...c,sumYaw:c.sumYaw+filtered.yaw,sumPitch:c.sumPitch+filtered.pitch,count:c.count+1};
}
export function updateHeadControl(state,source,signal,stamp,received=stamp){
 if(!Number.isFinite(stamp)||!Number.isFinite(received))return;
 const old=state[source];if(old&&stamp<=old.stamp)return;
 if(!signal||!Number.isFinite(signal.yaw+signal.pitch)||received-stamp>550){
  if(old)state[source]={...old,stamp,valid:false,candidate:null};return;
 }
 const dt=old?clamp((stamp-old.stamp)/1000,.012,.35):.1;
 const filtered=old?.valid?{yaw:damp(old.filtered.yaw,signal.yaw,dt,18),pitch:damp(old.filtered.pitch,signal.pitch,dt,16)}:{...signal};
 let baseline=old?.baseline||(!state.auto?{...filtered}:null),candidate=null;
 if(!baseline&&state.auto){
  candidate=neutralCandidate(state,source,signal,filtered,stamp,received,old);
  if(candidate&&stamp-candidate.since>=550&&candidate.count>=3){
   baseline={yaw:candidate.sumYaw/candidate.count,pitch:candidate.sumPitch/candidate.count};candidate=null;
  }
 }
 // Adapt tiny, near-neutral drift only; deliberate head turns remain commands.
 if(baseline&&old?.valid&&old.baseline&&Math.abs(filtered.yaw-baseline.yaw)<(source==='mesh'?.037:.015)&&Math.abs(filtered.pitch-baseline.pitch)<.04){
  baseline={yaw:damp(baseline.yaw,filtered.yaw,dt,.28),pitch:damp(baseline.pitch,filtered.pitch,dt,.28)};
 }
 state[source]={filtered,baseline,candidate,stamp,received,valid:true};
}
export function calibrateHead(state,now){
 let n=0;for(const source of HEAD_SOURCES){const r=state[source];if(fresh(r,now)){r.baseline={...r.filtered};r.candidate=null;n++;}else if(r)state[source]=null;}
 return n;
}
export function headCalibrationStatus(state,now){
 if(HEAD_SOURCES.some(s=>ready(state[s],now)))return 'ready';
 if(HEAD_SOURCES.some(s=>fresh(state[s],now)))return 'centering';
 if(HEAD_SOURCES.some(s=>state[s]?.baseline))return 'reacquiring';
 return 'waiting';
}
export function getHeadControl(state,now,sensitivity=.85){
 const source=HEAD_SOURCES.find(s=>ready(state[s],now))||null;
 if(!source)return {yaw:0,pitch:0,source:null};
 const {filtered:f,baseline:b}=state[source],g=clamp(sensitivity,.35,1.6);
 const mesh=source==='mesh',x=deadzone(f.yaw-b.yaw,mesh?.045:.022),y=deadzone(b.pitch-f.pitch,mesh?.065:.045);
 const yaw=clamp(x*(mesh?2.25:3.6)*g,-.65,.65),pitch=clamp(y*(mesh?.80:.95)*g,-.28,.28);
 return {yaw:yaw===0?0:yaw,pitch:pitch===0?0:pitch,source};
}

// One stroke = raise both hands ahead, sweep them out and down, then return.
// Coordinates are shoulder-width normalized and torso-relative, not webcam depth.
export function createRowGesture(){return {source:null,history:[],last:-Infinity,received:-Infinity,speed:0,until:-Infinity,raised:null,count:0,stage:'ready',cooldown:-Infinity};}
function clearWalk(s){const count=s.count;Object.assign(s,createRowGesture(),{count});}
export function cancelRowGesture(s){clearWalk(s);}
const usable=p=>p&&Number.isFinite(p.y+p.x)&&!p.held;
export function updateRowGesture(s,source,pair,stamp,received=stamp){
 if(!Number.isFinite(stamp)||!Number.isFinite(received))return false;
 if(source===s.source&&stamp<=s.last)return false;
 if(received-stamp>520||pair?.some(p=>p?.held||p?.circle)){clearWalk(s);return false;}
 if(!pair||pair.length!==2||!pair.every(usable)){
  // A completed stroke may finish briefly when the hands drop out of view.
  // Do not create or rearm a stroke on missing input, or keep moving indefinitely.
  if(s.speed&&received<s.until&&received-s.received<420){s.history=[];s.raised=null;s.last=stamp;return false;}
  clearWalk(s);return false;
 }
 if(s.source!==source||stamp-s.last>650){clearWalk(s);s.source=source;}
 s.last=stamp;s.received=received;
 const current=pair.map(p=>({x:p.x,y:p.y})).sort((a,b)=>a.x-b.x);
 const width=current[1].x-current[0].x;
 // Hands that touch/cross are not a rowing gesture. Require two separate hands.
 if(width<.12){clearWalk(s);return false;}
 s.history=s.history.filter(v=>stamp-v.t<=750);
 if(s.stage==='cooldown'&&stamp>=s.cooldown){s.stage='ready';s.history=[];s.raised=null;}
 if(s.stage==='ready'&&width<1.10){
  for(const h of s.history){
   const rise=current.map((p,i)=>p.y-h.p[i].y);
   if(stamp-h.t>=24&&Math.min(...rise)>.055&&Math.max(...rise)>.085){
    s.raised={p:current,t:stamp,width};s.stage='sweep';break;
   }
  }
 }
 if(s.stage==='sweep'){
  if(stamp-s.raised.t>850){s.stage='ready';s.raised=null;}
  else{
   const high=s.raised;
   const outward=[high.p[0].x-current[0].x,current[1].x-high.p[1].x];
   const down=current.map((p,i)=>high.p[i].y-p.y);
   if(stamp-high.t>=24&&Math.min(...outward)>.045&&width-high.width>.12&&Math.min(...down)>.025&&Math.max(...down)>.045){
    s.count++;s.speed=clamp(3.1+(width-high.width)*2.2,3.35,5.0);s.until=received+880;
    s.stage='cooldown';s.cooldown=stamp+180;s.raised=null;s.history=[];return true;
   }
   // Follow the rising hands to their apex before starting the outward sweep.
   if(current.every((p,i)=>p.y>high.p[i].y+.012)&&width<high.width+.13)s.raised={p:current,t:stamp,width};
  }
 }
 s.history.push({t:stamp,p:current});return false;
}
export function rowSpeed(s,now){
 if(now-s.received>420||now>=s.until||!s.speed)return 0;
 return s.speed*Math.min(clamp((s.until-now)/150,0,1),clamp((420-(now-s.received))/110,0,1));
}
