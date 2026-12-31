// Single visual retargeter for the latest measured arm and controller.
// All lengths stay fixed; uncertain observations never drive locomotion.
import {freshMarker,preciseMarker,markerDelta} from './joy-arm-pose-core.js?v=2';
const v=(x=0,y=0,z=0)=>({x,y,z});
const add=(a,b,k=1)=>v(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k);
const sub=(a,b)=>add(a,b,-1);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a,b)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const len=a=>Math.hypot(a.x,a.y,a.z);
const unit=a=>{const n=Math.max(.000001,len(a));return v(a.x/n,a.y/n,a.z/n);};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const mix=(a,b,t)=>add(a,sub(b,a),t);
const project=(p,a)=>add(p,a,-dot(p,a));
const finite=p=>p&&Number.isFinite(p.x+p.y+p.z);
export const createLiveArm=()=>({target:null,upper:null,source:'rest',reference:null,poseAt:-Infinity,markerAt:-Infinity});
function insideTorso(p){return Math.abs(p.x)<.30&&p.y>.44&&p.y<1.32&&p.z>-.22&&p.z<.29;}
export function constrainLiveWrist(shoulder,target,lengths){
 const total=lengths.upper+lengths.lower,max=total-.003,min=total*.245;
 let p=v(clamp(target.x,-1.85,1.85),clamp(target.y,.075,2.52),clamp(target.z,-1.65,.22));
 if(insideTorso(p))p.z=-.24;
 let delta=sub(p,shoulder),d=len(delta);
 if(d<.025){delta=v(0,-.12,-.30);d=len(delta);}
 return add(shoulder,unit(delta),clamp(d,min,max));
}
export function stepLiveArm(s,{goal=null,marker=null,markerTarget=null,rest,shoulder,lengths,now,dt,cameraOn=true,side=1}){
 marker=preciseMarker(marker);
 const live=cameraOn&&freshMarker(marker,now),ai=!!goal&&cameraOn;
 const fallback=v(side*.72,-.42,-.16);
 let target,upper,source;
 if(ai){
  target=goal.target;upper=goal.upper;source=goal.marker?'fusion':'pose';
  if(goal.marker)s.reference={target:{...target},marker:goal.marker,obs:goal.observation,upper:goal.upper,t:now};
  s.poseAt=goal.t;
 }else if(live){
  // Keep the calibrated wrist origin and last actual elbow when the AI
  // misses a frame. Current tag motion continues without a source jump.
  const ref=s.reference;
  if(ref&&marker.t>=ref.marker.t){
   const displacement=markerDelta(ref.marker,marker,ref.obs),n=len(displacement);
   target=add(ref.target,displacement,Math.min(1,1.7/Math.max(.001,n)));
   upper=unit(mix(ref.upper,fallback,clamp((now-ref.t-200)/850,0,.8)));source='marker-assisted';
  }else{target=markerTarget??rest;upper=s.upper??fallback;source='marker';}
 }else if(cameraOn&&s.target&&s.source!=='rest'){
  target=s.target;upper=s.upper??fallback;source='held';
 }else{
  target=rest;upper=fallback;source='rest';s.reference=null;s.poseAt=-Infinity;s.markerAt=-Infinity;
 }
 target=constrainLiveWrist(shoulder,target,lengths);
 if(!s.target||!finite(s.target))s.target=target;
 else{
  // One adaptive filter, not a chain of wrist, pose-blend and IK filters.
  // Fast moves use the newest frame within one or two rendering intervals.
  // Interpolate direction and reach separately: no false elbow collapse
  // when an extended wrist changes direction across the body.
  const a=sub(s.target,shoulder),b=sub(target,shoulder),gap=len(sub(b,a)),time=clamp(dt||1/60,0,.055);
  const rate=source==='rest'?15:gap>.10?125:gap>.025?74:35;
  const f=1-Math.exp(-time*rate),u=mix(unit(a),unit(b),f),reach=len(a)+(len(b)-len(a))*f;
  s.target=len(u)>.04?add(shoulder,unit(u),reach):add(shoulder,unit(b),reach);
  s.target=constrainLiveWrist(shoulder,s.target,lengths);
 }
 const rate=ai?56:source==='held'?0:18;
 s.upper=s.upper?unit(mix(s.upper,upper,1-Math.exp(-clamp(dt||1/60,0,.055)*rate))):unit(upper);
 s.source=source;if(live)s.markerAt=marker.t;
 return {target:s.target,upper:s.upper,source,tracked:source!=='rest'};
}
function rotate(p,axis,a){return add(add(v(),p,Math.cos(a)),cross(axis,p),Math.sin(a));}
export function solveLiveArm(ik,shoulder,actualWrist,upperHint,dt,side=1,observed=false){
 const U=ik.lengths.upper,L=ik.lengths.lower,dlt=sub(constrainLiveWrist(shoulder,actualWrist,ik.lengths),shoulder),d=len(dlt),axis=unit(dlt);
 const along=(U*U-L*L+d*d)/(2*d),height=Math.sqrt(Math.max(0,U*U-along*along));
 let prior=ik.pole?project(ik.pole,axis):v(),wanted=finite(upperHint)?project(upperHint,axis):v();
 if(len(prior)<.04)prior=project(v(side*.72,-.5,-.14),axis);
 if(len(prior)<.04)prior=project(v(0,0,-1),axis);
 prior=unit(prior);
 // An almost straight arm has an unobservable bend plane. Retain the
 // existing elbow plane instead of reacting to noisy 180-degree changes.
 if(len(wanted)>.10&&height>.07){
  wanted=unit(wanted);
  const angle=Math.atan2(dot(axis,cross(prior,wanted)),clamp(dot(prior,wanted),-1,1));
  const rate=observed?42:22;
  prior=unit(rotate(prior,axis,clamp(angle,-rate*clamp(dt||1/60,0,.06),rate*clamp(dt||1/60,0,.06))));
 }
 const base=add(shoulder,axis,along);
 // Avoid a geometric elbow intersection with the torso without changing
 // wrist position, arm lengths or rejecting an intentional crossing.
 let pole=prior,elbow=add(base,pole,height);
 if(insideTorso(elbow)){
  for(const offset of [.26,-.26,.52,-.52,.79,-.79,1.05,-1.05,1.57,-1.57,2.09,-2.09,Math.PI]){
   const p=unit(rotate(prior,axis,offset)),e=add(base,p,height);
   if(!insideTorso(e)){pole=p;elbow=e;break;}
  }
 }
 ik.pole=pole;ik.axis=axis;
 return {shoulder,elbow,wrist:add(shoulder,axis,d)};
}
