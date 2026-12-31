// Local pose/AprilTag fusion. Anatomical joints determine reachable distance;
// uniquely identified controller markers refine the wrist direction. Neither
// a missing marker nor a pose estimate can generate locomotion.
import {continuousDirections} from './stable-arm-core.js';
const v=(x=0,y=0,z=0)=>({x,y,z});
const sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const add=(a,b,k=1)=>v(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k);
const len=a=>Math.hypot(a.x,a.y,a.z);
const unit=a=>{const n=Math.max(.00001,len(a));return v(a.x/n,a.y/n,a.z/n);};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const valid=(p,q=.45)=>p&&Number.isFinite(p.x+p.y+p.z)&&Math.min(p.visibility??1,p.presence??1)>=q;
const IDs={left:[11,13,15],right:[12,14,16]};
const screenValid=p=>valid(p)&&p.x>-.12&&p.x<1.12&&p.y>-.12&&p.y<1.12;
export const POSE_MAX_AGE=310;
export function observedArms(sample,{facing='user',flip=false,aspect=4/3}={}){
 const result={left:null,right:null};
 if(!sample||!Number.isFinite(sample.timestamp)||!sample.landmarks?.length)return result;
 const xSign=(facing==='user'?-1:1)*(flip?-1:1),a=clamp(aspect,.5,2.5);
 const ls=sample.landmarks,ws=sample.world||[],left=ls[11],right=ls[12];
 const bodySpan=screenValid(left)&&screenValid(right)?Math.hypot((left.x-right.x)*a,left.y-right.y):.22;
 const scale=clamp(.62/Math.max(.10,bodySpan),1.2,6.2);
 for(const [side,ids] of Object.entries(IDs)){
  const im=ids.map(i=>ls[i]),w=ids.map(i=>ws[i]);
  if(!im.every(screenValid))continue;
  const image=im.map(p=>v(p.x*a*xSign,-p.y,p.z*a));
  const metric=w.every(p=>valid(p,.38))?w.map(p=>v(p.x*xSign,-p.y,p.z)):null;
  const sane=metric&&[len(sub(metric[1],metric[0])),len(sub(metric[2],metric[1]))].every(n=>n>.055&&n<.65);
  // In the absence of useful metric joints, image landmarks still give a
  // lower-confidence approximate reach and bend.
  const source=sane?metric:image,dirs=continuousDirections(source,image);
  if(!dirs)continue;
  const quality=Math.min(...im.map(p=>Math.min(p.visibility??1,p.presence??1)));
  result[side]={...dirs,quality,metric:!!sane,t:sample.timestamp,screenWrist:im[2],screenShoulder:im[0],aspect:a,xSign,scale};
 }
 return result;
}
export function freshArm(obs,now){return !!obs&&Number.isFinite(now)&&now>=obs.t&&now-obs.t<=POSE_MAX_AGE;}
export function fusedArmGoal(obs,marker,shoulder,lengths,now){
 if(!freshArm(obs,now))return null;
 const U=lengths.upper,L=lengths.lower,max=U+L-.003;
 const chord=add(v(obs.upper.x*U,obs.upper.y*U,obs.upper.z*U),obs.lower,L);
 const reach=clamp(len(chord),.10,max);
 let delta=chord;
 if(marker?.visible&&!marker.partial&&Number.isFinite(marker.t)&&now>=marker.t&&now-marker.t<=205){
  const dx=(marker.x-obs.screenWrist.x)*obs.aspect,dy=marker.y-obs.screenWrist.y;
  // A distant mismatched landmark must not hijack a controller's identity.
  // Tolerance allows the tag center to be offset from the actual wrist.
  if(Math.hypot(dx,dy)>.30)return null;
  const correction=v(dx*obs.xSign*obs.scale,-dy*obs.scale,0),n=len(correction);
  delta=add(delta,correction,.75*Math.min(1,.38/Math.max(.001,n)));
 }
 if(len(delta)<.025)delta=v(0,-1,0);
 // Preserve measured elbow flexion even if marker perspective is noisy.
 const target=add(shoulder,unit(delta),reach);
 return {target,upper:obs.upper,reach,quality:obs.quality,metric:obs.metric};
}
