import {measuredArmTriangle} from './arm-rig-core.js?v=0.5.5';
// Body landmarks use MediaPipe's anatomical indices, not screen order.
// The front-camera image is NOT mirrored until display/retargeting.
import {clamp,damp,deadzone} from './tracking-core.js?v=0.5.5';
export const BODY_CONNECTIONS=[[0,1],[1,2],[2,3],[3,7],[0,4],[4,5],[5,6],[6,8],[9,10],[11,12],[11,13],[13,15],[15,17],[15,19],[15,21],[17,19],[12,14],[14,16],[16,18],[16,20],[16,22],[18,20],[11,23],[12,24],[23,24],[23,25],[25,27],[27,29],[29,31],[27,31],[24,26],[26,28],[28,30],[30,32],[28,32]];
export const ARM_IDS=[[11,13,15],[12,14,16]];
export const confidence=p=>p&&Number.isFinite(p.x+p.y+p.z)?Math.min(p.visibility??1,p.presence??1):0;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const screenDistance=(a,b,aspect)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});
export function createBodyState(){return {points:Array(33).fill(null),world:Array(33).fill(null),seen:Array(33).fill(-Infinity),observed:Array(33).fill(false),time:-Infinity,frame:null,armNeutral:[null,null],arms:[null,null],ready:false};}
export function getJoint(s,i,now,maxAge=400){return s.points[i]&&now-s.seen[i]<=maxAge&&now-s.seen[i]>=-180?s.points[i]:null;}
function updateJoint(old,p,dt){
 if(!old)return {...p};
 const speed=dist(old,p)/Math.max(.018,dt);
 const f=1-Math.exp(-dt*clamp(22+speed*38,22,75));
 return {...p,x:old.x+(p.x-old.x)*f,y:old.y+(p.y-old.y)*f,z:old.z+(p.z-old.z)*f};
}
export function updateBody(s,landmarks,world,stamp,aspect=4/3){
 if(!Number.isFinite(stamp)||stamp<=s.time)return s;
 const dt=clamp((stamp-s.time)/1000,.012,.25);s.time=stamp;
 for(let i=0;i<33;i++){
  const p=landmarks?.[i],w=world?.[i],good=confidence(p)>=.43&&p.x>-.18&&p.x<1.18&&p.y>-.18&&p.y<1.18;
  s.observed[i]=good;
  if(!good)continue;
  const first=stamp-s.seen[i]>500;
  s.points[i]=updateJoint(first?null:s.points[i],p,dt);
  s.world[i]=confidence(w)>=.38?updateJoint(first?null:s.world[i],w,dt):null;
  s.seen[i]=stamp;
 }
 // Maintain calibration relative to the current torso rather than to a screen location.
 // Correct apparent shoulder width for perspective/foreshortening when world pose is usable.
 const a=getJoint(s,11,stamp,180),b=getJoint(s,12,stamp,180);
 if(a&&b&&s.observed[11]&&s.observed[12]){
  const center=midpoint(a,b),wa=s.world[11],wb=s.world[12];
  let projection=1,metricWidth=null;
  if(wa&&wb){metricWidth=dist(wa,wb);if(metricWidth>.12&&metricWidth<.85)projection=clamp(Math.hypot(wa.x-wb.x,wa.y-wb.y)/metricWidth,.45,1);else metricWidth=null;}
  const span=clamp(screenDistance(a,b,aspect)/projection,.09,.95);
  const old=s.frame,reset=!old||stamp-old.time>800;
  // Smooth scale, but follow the shoulder center rapidly so leaning/moving closer doesn't steer.
  const hipA=getJoint(s,23,stamp,180),hipB=getJoint(s,24,stamp,180);
  s.frame={center:reset?center:updateJoint(old.center,center,dt),span:reset?span:damp(old.span,span,dt,14),metricWidth:metricWidth||.38,worldCenter:wa&&wb?midpoint(wa,wb):null,hipCenter:hipA&&hipB?midpoint(hipA,hipB):null,aspect,time:stamp};
  s.ready=true;
 }
 for(let i=0;i<2;i++){
  const ids=ARM_IDS[i],joints=ids.map(id=>getJoint(s,id,stamp,240));
  if(!s.frame||stamp-s.frame.time>350||!joints.every(Boolean)||!ids.every(id=>s.observed[id]))continue;
  const signal=armSignal(s.frame,joints);
  const previous=s.arms[i],moving=previous?Math.hypot(signal.x-previous.signal.x,signal.y-previous.signal.y)/dt:Infinity;
  let neutral=s.armNeutral[i];
  // Initialise once, then only correct small neutral drift while the arm is nearly still.
  // A sustained aiming gesture must never become the new neutral.
  if(!neutral){neutral={...signal};s.armNeutral[i]=neutral;}
  else if(moving<.26&&Math.hypot(signal.x-neutral.x,signal.y-neutral.y)<.13){
   neutral.x=damp(neutral.x,signal.x,dt,.45);neutral.y=damp(neutral.y,signal.y,dt,.45);
  }
  s.arms[i]={signal,time:stamp,joints};
 }
 return s;
}
export function calibrateBody(s,now){
 let count=0;
 for(let i=0;i<2;i++)if(s.arms[i]&&now-s.arms[i].time<500&&ARM_IDS[i].every(id=>s.observed[id])){s.armNeutral[i]={...s.arms[i].signal};count++;}
 return count;
}
export function armSignal(frame,[shoulder,elbow,wrist]){
 const scale=Math.max(.09,frame.span),a=frame.aspect;
 // Shoulder-to-wrist displacement + forearm direction, using body-scaled coordinates.
 // The sign mirrors the webcam, consistently with the avatar and camera.
 return {x:-(.74*(wrist.x-shoulder.x)+.26*(wrist.x-elbow.x))*a/scale,y:-(.74*(wrist.y-shoulder.y)+.26*(wrist.y-elbow.y))/scale};
}
export function armPoseSignal(s,i,now){const a=s.arms[i];return a&&now-a.time<500&&ARM_IDS[i].every(id=>s.observed[id])?{signal:a.signal,neutral:s.armNeutral[i],fresh:true}:null;}
export function poseSteering(samples,gain=1){
 const eligible=samples.filter(s=>s?.fresh&&s.signal&&s.neutral&&!s.held);
 if(!eligible.length)return {yaw:0,pitch:0};
 // Nearby wrists are usually a two-hand interaction, not a look gesture.
 if(samples.length===2&&samples.every(s=>s?.wrist)&&Math.hypot(samples[0].wrist.x-samples[1].wrist.x,samples[0].wrist.y-samples[1].wrist.y)<.11)return {yaw:0,pitch:0};
 const d=eligible.map(s=>({x:deadzone(s.signal.x-s.neutral.x,.105),y:deadzone(s.signal.y-s.neutral.y,.14)}));
 const axis=k=>{
  if(d.length===1)return d[0][k];
  const a=d[0][k],b=d[1][k];
  // Follow a purposeful single arm or two arms moving together. Equally opposed gestures cancel.
  return Math.sign(a)===Math.sign(b)?(Math.abs(a)>Math.abs(b)?a:b)*.80:(a+b);
 };
 const x=axis('x'),y=axis('y');
 return {yaw:x===0?0:clamp(-x*2.7*gain,-2.25,2.25),pitch:y===0?0:clamp(y*1.9*gain,-1.5,1.5)};
}
export function mapBodyPoint(frame,point,world,sensitivity=1){
 if(!frame||!point)return null;
 const scale=.74/Math.max(.09,frame.span);
 // Use an estimated anatomical depth when world pose is available. Image z is the fallback.
 const depth=frame.worldCenter&&world? (world.z-frame.worldCenter.z)*(.74/Math.max(.22,frame.metricWidth)):(point.z-frame.center.z)*scale*frame.aspect;
 return {x:clamp((frame.center.x-point.x)*frame.aspect*scale*sensitivity,-2.2,2.2),y:clamp((frame.center.y-point.y)*scale*sensitivity-.43,-1.7,1.2),z:clamp(-.82+depth*sensitivity,-2.4,-.34)};
}
export function bodyArm(s,i,now,sensitivity=1){
 if(!s.frame||now-s.frame.time>650)return null;
 const ids=ARM_IDS[i],p=ids.map(id=>getJoint(s,id,now,600));
 if(!p.every(Boolean))return null;
 const [shoulder,elbow,wrist]=p.map((v,j)=>mapBodyPoint(s.frame,v,s.world[ids[j]],sensitivity));
 // Shoulders belong closer to the avatar camera; elbows/wrists use the actual pose.
 shoulder.z=-.20;elbow.z=clamp(elbow.z+.20,-1.9,-.22);wrist.z=clamp(wrist.z,-2.5,-.53);
 return {shoulder,elbow,wrist,triangle:measuredArmTriangle(p,ids.map(id=>s.world[id]),s.frame.aspect),imageTriangle:measuredArmTriangle(p,null,s.frame.aspect),screenWrist:p[2],time:Math.min(...ids.map(id=>s.seen[id])),fresh:ids.every(id=>now-s.seen[id]<420)};
}
// Pair detailed hand detections with anatomical pose wrists. Avoid screen-side swaps when crossed.
export function poseHandSlots(landmarks,s,now,aspect=4/3){
 if(!landmarks?.length)return null;
 const anchors=ARM_IDS.map(ids=>getJoint(s,ids[2],now,350));
 if(!anchors.every(Boolean)||!ARM_IDS.every(ids=>s.observed[ids[2]])||screenDistance(anchors[0],anchors[1],aspect)<.085)return null;
 const d=landmarks.filter(l=>l?.length===21).slice(0,2);
 const cost=(l,i)=>screenDistance(l[0],anchors[i],aspect);
 if(d.length===1){const a=cost(d[0],0),b=cost(d[0],1),i=a<=b?0:1;if(cost(d[0],i)>.19||Math.abs(a-b)<.025)return null;const o=[null,null];o[i]=d[0];return o;}
 if(d.length!==2)return null;
 const direct=cost(d[0],0)+cost(d[1],1),cross=cost(d[0],1)+cost(d[1],0);
 if(Math.abs(direct-cross)<.05)return null;
 const o=direct<=cross?d:[d[1],d[0]];
 return o.every((l,i)=>cost(l,i)<.24)?o:null;
}
