// Fused local hand retargeting. Screen coordinates preserve the measured
// silhouette, metric landmarks supply depth, and calibrated segment lengths
// limit implausible stretching. No pose or camera data leaves the browser.
import {clamp,damp,palmSize,metricHandPoints,visibleHandPoint} from './tracking-core.js?v=0.6.2';
const PARENTS=[-1,0,1,2,3,0,5,6,7,0,9,10,11,0,13,14,15,0,17,18,19];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const valid=p=>p&&Number.isFinite(p.x+p.y+p.z);
const zero=()=>({x:0,y:0,z:0});
const sub=(a,b,k=1)=>({x:(a.x-b.x)*k,y:(a.y-b.y)*k,z:(a.z-b.z)*k});
const add=(a,b,k=1)=>({x:a.x+b.x*k,y:a.y+b.y*k,z:a.z+b.z*k});
const mix=(a,b,t)=>a+(b-a)*t;
function limit(v,max){const d=Math.hypot(v.x,v.y,v.z);return d>max?{x:v.x*max/d,y:v.y*max/d,z:v.z*max/d}:v;}
export function createHandPose(){return {lengths:Array(21).fill(null),points:null,velocity:null,stamp:-Infinity,metric:false,contact:false};}
export function updateHandPose(state,image,world,aspect=4/3,stamp=0,contact=false){
 if(image?.length!==21||!image.every(valid)||!Number.isFinite(stamp)||stamp<=state.stamp)return false;
 const apparent=palmSize(image,aspect);
 if(!Number.isFinite(apparent)||apparent<.003)return false;
 const dt=clamp((stamp-state.stamp)/1000,.012,.22),consecutive=state.points&&stamp-state.stamp<340;
 const metric=metricHandPoints(world,.16);
 // Apparent width shrinks when a palm is edge-on. Use the metric projection
 // to retain measured screen-plane angles without inflating a turned palm.
 const projection=metric?clamp(palmSize(metric,1)/.16,.28,1):1;
 const scale=.16*projection/apparent,w=image[0];
 const screen=image.map(p=>({x:(w.x-p.x)*aspect*scale,y:(w.y-p.y)*scale,z:clamp((p.z-w.z)*aspect*scale,-.24,.24)}));
 const fused=screen.map((p,i)=>{
  if(!metric)return {...p};
  const m=metric[i];
  // Use image x/y as the dominant signal; keep measured metric depth.
  // When the models disagree, do not let metric orientation override visible
  // finger placement or turn an open palm into a rotated phantom hand.
  const disagreement=Math.hypot(p.x-m.x,p.y-m.y);
  const weight=disagreement>.075?.08:.22;
  return {x:mix(p.x,m.x,weight),y:mix(p.y,m.y,weight),z:mix(p.z,m.z,.88)};
 });
 fused[0]=zero();
 for(let i=1;i<21;i++){
  const j=PARENTS[i];
  if(metric){
   const length=dist(metric[i],metric[j]);
   if(length>.009&&length<.18){
    const old=state.lengths[i];
    if(!old)state.lengths[i]=length;
    else if(length/old>.78&&length/old<1.28)state.lengths[i]=damp(old,length,dt,2.0);
   }
  }
  const expected=state.lengths[i];
  if(!expected||!metric)continue;
  const seg=sub(fused[i],fused[j]),length=dist(fused[i],fused[j]);
  // Only correct pronounced outliers. The visible silhouette and fingertip
  // contact are more important than forcing a rigid model to every noisy frame.
  if(length>expected*1.37&&length>1e-6){
   const k=expected*1.37/length;
   fused[i]=add(fused[j],seg,k);
  }else if(length<expected*.43&&length>.005){
   const k=expected*.43/length;
   fused[i]=add(fused[j],seg,k);
  }
 }
 // Project clearly open fingers onto their measured base-to-tip line.
 // Preserve curled fingers and the thumb/index circle gesture.
 for(const [base,mid,distal,tip] of [[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]]){
  if(contact&&base===5)continue;
  const ids=[base,mid,distal,tip],flat=p=>({x:p.x,y:p.y,z:0});
  const lens=ids.slice(1).map((id,i)=>dist(flat(screen[id]),flat(screen[ids[i]])));
  const total=lens.reduce((a,b)=>a+b,0),chord=dist(flat(screen[base]),flat(screen[tip]));
  if(total<.045||chord/total<.965)continue;
  const path=ids.slice(1).reduce((sum,id,i)=>sum+dist(fused[id],fused[ids[i]]),0),end=dist(fused[base],fused[tip]);
  if(path<.03||end/path<.72)continue;
  const direction=sub(fused[tip],fused[base],1/Math.max(.001,end));
  let length=0;for(let i=1;i<4;i++){length+=lens[i-1];fused[ids[i]]=add(fused[base],direction,end*length/total);}
 }
 if(contact){
  // A detected thumb/index circle should visibly touch rather than leaving
  // an artificial gap from the two independent landmark estimates.
  const a=fused[4],b=fused[8],d=dist(a,b);
  const screenGap=Math.hypot(screen[4].x-screen[8].x,screen[4].y-screen[8].y);
  if(screenGap<.035||d<.075){
   const center=add(a,sub(b,a),.5);
   if(screenGap<.035){center.x=(screen[4].x+screen[8].x)*.5;center.y=(screen[4].y+screen[8].y)*.5;}
   fused[4]={...center};fused[8]={...center};
  }
 }
 const v=fused.map((p,i)=>consecutive?limit(sub(p,state.points[i],1/dt),1.4):zero());
 state.velocity=v.map((p,i)=>consecutive&&state.velocity?{x:mix(state.velocity[i].x,p.x,.75),y:mix(state.velocity[i].y,p.y,.75),z:mix(state.velocity[i].z,p.z,.75)}:p);
 state.points=fused;state.stamp=stamp;state.metric=!!metric;state.contact=contact;return true;
}
export function sampleHandPose(state,now,predict=true){
 if(!state.points||now-state.stamp>700)return null;
 const seconds=predict&&!state.contact?clamp((now-state.stamp)/1000,0,.035):0;
 return state.points.map((p,i)=>add(p,limit(sub(state.velocity?.[i]||zero(),zero(),seconds),.018)));
}
export function createWristDepth(){return {anchor:null,space:null,z:null,stamp:-Infinity};}
export function wristDepth(state,correctedSize,torsoSpan,poseZ,fallbackZ,stamp,sensitivity=1,steady=false,poseWeight=.66){
 const useTorso=Number.isFinite(torsoSpan)&&torsoSpan>.06,space=useTorso?'torso':'image';
 const scale=correctedSize/(useTorso?torsoSpan:1),pose=Number.isFinite(poseZ)?clamp(poseZ,-2.7,-.53):null;
 if(!Number.isFinite(scale)||scale<=0)return clamp(pose??fallbackZ,-2.7,-.53);
 const dt=clamp((stamp-state.stamp)/1000,.012,.25);
 if(!state.anchor||state.space!==space||stamp-state.stamp>800){
  state.anchor={scale,z:pose??state.z??fallbackZ};state.space=space;
 }
 const relative=Math.log(clamp(scale/state.anchor.scale,.35,2.8));
 const inferred=state.anchor.z-relative*1.28*sensitivity;
 const target=clamp(pose===null?inferred:pose*clamp(poseWeight,.15,.85)+inferred*(1-clamp(poseWeight,.15,.85)),-2.7,-.53);
 // Calibration adapts only to tiny drift, not an intentional reach.
 if(steady&&pose!==null&&Math.abs(relative)<.075&&Math.abs(pose-state.anchor.z)<.12){
  state.anchor.scale=damp(state.anchor.scale,scale,dt,.42);
  state.anchor.z=damp(state.anchor.z,pose,dt,.55);
 }
 state.z=target;state.stamp=stamp;return target;
}
// Where possible retain real lateral movement by allowing a modest depth
// offset, rather than pinning the wrist to the same viewport-edge position.
export function fitTrackedWrist(point,aspect,fov=71){
 const z=clamp(point.z,-2.7,-.53),depth=-z,slope=Math.tan(fov*Math.PI/360);
 const neededX=(Math.abs(point.x)+.045)/(slope*Math.max(.35,aspect)*.87);
 const neededY=(Math.abs(point.y)+.075)/(slope*.83);
 const d=clamp(Math.max(depth,Math.min(depth+.55,Math.max(neededX,neededY))),.53,2.7);
 return visibleHandPoint({...point,z:-d},aspect,fov);
}
