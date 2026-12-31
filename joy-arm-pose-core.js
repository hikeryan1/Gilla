// Local pose/AprilTag fusion. Anatomical joints determine reachable distance;
// uniquely identified controller markers refine the wrist direction. Neither
// a missing marker nor a pose estimate can generate locomotion.
import {continuousDirections} from './stable-arm-core.js';
const v=(x=0,y=0,z=0)=>({x,y,z});
const sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const add=(a,b,k=1)=>v(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k);
const len=a=>Math.hypot(a.x,a.y,a.z);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const unit=a=>{const n=Math.max(.00001,len(a));return v(a.x/n,a.y/n,a.z/n);};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const valid=(p,q=.45)=>p&&Number.isFinite(p.x+p.y+p.z)&&Math.min(p.visibility??1,p.presence??1)>=q;
const IDs={left:[11,13,15],right:[12,14,16]};
const screenValid=p=>valid(p)&&p.x>-.12&&p.x<1.12&&p.y>-.12&&p.y<1.12;
export const POSE_MAX_AGE=310;
const planar=a=>Math.hypot(a.x,a.y);
// A reliable image segment determines the visible direction. Metric AI
// depth supplies foreshortening, but cannot point the elbow the opposite
// way from a clearly observed camera silhouette.
function reconcileSegment(metric,image){
 const m=unit(metric),p=planar(image);if(p<.026||planar(m)<.16)return m;
 const q=unit(v(image.x,image.y,0)),mxy=unit(v(m.x,m.y,0));
 const agreement=dot(q,mxy),weight=agreement<.35?.94:.70;
 const xy=unit(add(mxy,sub(q,mxy),weight)),z=clamp(m.z,-.974,.974),r=Math.sqrt(1-z*z);
 return v(xy.x*r,xy.y*r,z);
}

export function observedArms(sample,{facing='user',flip=false,aspect=4/3,markerRefs={}}={}){
 const result={left:null,right:null};
 if(!sample||!Number.isFinite(sample.timestamp)||!sample.landmarks?.length)return result;
 const xSign=(facing==='user'?-1:1)*(flip?-1:1),a=clamp(aspect,.5,2.5);
 const ls=sample.landmarks,ws=sample.world||[],left=ls[11],right=ls[12];
 const bodySpan=screenValid(left)&&screenValid(right)?Math.hypot((left.x-right.x)*a,left.y-right.y):.22;
 const scale=clamp(.62/Math.max(.10,bodySpan),1.2,6.2);
 for(const [side,ids] of Object.entries(IDs)){
  const im=ids.map(i=>ls[i]),w=ids.map(i=>ws[i]);
  // The controller itself can hide the wrist joint. A timestamp-matched
  // identified marker supplies that endpoint if shoulder and elbow are seen.
  let wristAssisted=false;const ref=preciseMarker(markerRefs[side]);
  if(!screenValid(im[2])&&screenValid(im[0])&&screenValid(im[1])&&ref?.visible&&!ref.partial&&Math.abs(ref.t-sample.timestamp)<=80){
   im[2]={x:ref.x,y:ref.y,z:Number.isFinite(im[2]?.z)?im[2].z:im[1].z,visibility:.60,presence:.60};wristAssisted=true;
  }
  if(!im.every(screenValid))continue;
  const image=im.map(p=>v(p.x*a*xSign,-p.y,p.z*a));
  const metric=!wristAssisted&&w.every(p=>valid(p,.38))?w.map(p=>v(p.x*xSign,-p.y,p.z)):null;
  const sane=metric&&[len(sub(metric[1],metric[0])),len(sub(metric[2],metric[1]))].every(n=>n>.055&&n<.65);
  // In the absence of useful metric joints, image landmarks still give a
  // lower-confidence approximate reach and bend.
  const source=sane?metric:image;
  const d1=reconcileSegment(sub(source[1],source[0]),sub(image[1],image[0])),d2=reconcileSegment(sub(source[2],source[1]),sub(image[2],image[1]));
  const dirs=continuousDirections([v(),d1,add(d1,d2)],image);
  if(!dirs)continue;
  const quality=Math.min(...im.map(p=>Math.min(p.visibility??1,p.presence??1)));
  result[side]={...dirs,quality,metric:!!sane,wristAssisted,t:sample.timestamp,screenWrist:im[2],screenShoulder:im[0],screenElbow:im[1],aspect:a,xSign,scale,facing};
 }
 return result;
}
export function freshArm(obs,now){return !!obs&&Number.isFinite(now)&&now>=obs.t&&now-obs.t<=POSE_MAX_AGE;}
export const freshMarker=(marker,now)=>!!marker?.visible&&!marker.partial&&Number.isFinite(marker.t)&&now>=marker.t&&now-marker.t<=205&&Number.isFinite(marker.x+marker.y);
export function preciseMarker(marker){
 if(!marker)return null;
 return Number.isFinite(marker.motionX+marker.motionY)?{...marker,x:marker.motionX,y:marker.motionY}:marker;
}
// Select the controller observation captured closest to the body AI frame.
// This prevents the slow AI frame from overriding a newer controller sample.
export function matchingMarker(history,stamp,maxGap=80){
 let best=null,gap=maxGap+1;
 for(const raw of history||[]){
  const p=preciseMarker(raw),d=Math.abs((p?.t??Infinity)-stamp);
  if(p?.visible&&!p.partial&&Number.isFinite(p.x+p.y)&&d<gap&&d<=maxGap){best=p;gap=d;}
 }
 return best;
}
export function markerDelta(from,to,obs){
 if(!from||!to||!obs)return v();
 const dx=(to.x-from.x)*obs.aspect*obs.xSign*obs.scale,dy=-(to.y-from.y)*obs.scale;
 // Apparent size is noisy during rotation. Use it only as a small depth
 // refinement, and use the camera-facing sign rather than inventing a jump.
 const z=from.area>0&&to.area>0?clamp(Math.log(to.area/from.area)*-.18*(obs.facing==='user'?1:-1),-.25,.25):0;
 return v(dx,dy,z);
}
export function fusedArmGoal(obs,rawMarker,shoulder,lengths,now,rawReference=null){
 if(!freshArm(obs,now))return null;
 const marker=preciseMarker(rawMarker),reference=preciseMarker(rawReference);
 const U=lengths.upper,L=lengths.lower,max=U+L-.003;
 const chord=add(v(obs.upper.x*U,obs.upper.y*U,obs.upper.z*U),obs.lower,L);
 const original=clamp(len(chord),.10,max);
 let delta=chord,reach=original,matched=null;
 if(freshMarker(marker,now)){
  const close=reference&&Math.abs(reference.t-obs.t)<=80?reference:Math.abs(marker.t-obs.t)<=80?marker:null;
  if(!close)return null;
  const dx=(close.x-obs.screenWrist.x)*obs.aspect,dy=close.y-obs.screenWrist.y;
  if(Math.hypot(dx,dy)>.30)return null;
  const correction=v(dx*obs.xSign*obs.scale,-dy*obs.scale,0),n=len(correction);
  delta=add(delta,correction,.40*Math.min(1,.25/Math.max(.001,n)));
  if(len(delta)>.025)delta=add(v(),unit(delta),original);
  // The marker since the AI exposure may be in a completely different
  // position. Apply that NEW displacement immediately, including reach.
  if(close!==marker&&marker.t>=close.t){
   const movement=markerDelta(close,marker,obs),m=len(movement);
   delta=add(delta,movement,Math.min(1,1.25/Math.max(.001,m)));
   reach=clamp(len(delta),.10,max);
  }
  matched=marker;
 }
 if(len(delta)<.025)delta=v(0,-1,0);
 const target=add(shoulder,unit(delta),reach);
 return {target,upper:obs.upper,reach,quality:obs.quality,metric:obs.metric,observation:obs,marker:matched,t:obs.t};
}
