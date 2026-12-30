// Camera-relative 3D wrist estimates from two independent landmark streams.
// A monocular camera has no measured range; perspective and metric pose are
// complementary estimates. Keep the shoulder-relative coordinate calibrated.
const v=(x=0,y=0,z=0)=>({x,y,z});
const sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const add=(a,b,k=1)=>v(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k);
const mul=(a,k)=>v(a.x*k,a.y*k,a.z*k);
const len=a=>Math.hypot(a.x,a.y,a.z);
const unit=a=>mul(a,1/Math.max(.00001,len(a)));
const mix=(a,b,k)=>add(a,sub(b,a),k);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const limit=(a,max)=>len(a)>max?mul(a,max/len(a)):a;
const valid=p=>p&&Number.isFinite(p.x+p.y+p.z);
const conf=p=>valid(p)?Math.min(p.visibility??1,p.presence??1):0;
const screenDist=(a,b,aspect)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
const mirror=a=>v(-a.x,-a.y,a.z);
const ids=[[11,13,15],[12,14,16]];
const FOCAL=.92; // approximate focal length in normalized image-height units
const NOMINAL_ARM=.59, NOMINAL_PALM=.085;
export function createSpatialBody(){return {frame:null,arms:[null,null],lengths:[NOMINAL_ARM,NOMINAL_ARM],stamp:-Infinity};}
export function updateSpatialBody(s,image,world,aspect,stamp){
 if(!Number.isFinite(stamp)||stamp<=s.stamp)return;
 s.stamp=stamp;
 const l=image?.[11],r=image?.[12],wl=world?.[11],wr=world?.[12];
 if(conf(l)<.48||conf(r)<.48)return;
 const span=screenDist(l,r,aspect);
 if(span<.022||span>1.2)return;
 const metric=conf(wl)>.45&&conf(wr)>.45;
 const mw=metric?Math.hypot(wl.x-wr.x,wl.y-wr.y):.38;
 if(mw<.07||mw>.75)return;
 const rawScale=span/mw,old=s.frame;
 const k=old&&stamp-old.stamp<450?.75:1;
 const scale=old?old.scale+(rawScale-old.scale)*k:rawScale;
 const frame={aspect,span,scale,distance:clamp(FOCAL/scale,.45,16),stamp,metric,shoulders:[l,r],worldShoulders:metric?[wl,wr]:[null,null]};
 s.frame=frame;
 for(let i=0;i<2;i++){
  const [a,b,c]=ids[i],sh=image[a],el=image[b],w=image[c],ws=world?.[a],we=world?.[b],ww=world?.[c];
  if(conf(sh)<.48||conf(w)<.38)continue;
  const hasMetric=[ws,ww].every(p=>conf(p)>.40);
  const d=hasMetric?sub(ww,ws):v((w.x-sh.x)*aspect/scale,(w.y-sh.y)/scale,(w.z-sh.z)*aspect/scale);
  const upper=hasMetric&&conf(we)>.40?sub(we,ws):conf(el)>.38?v((el.x-sh.x)*aspect/scale,(el.y-sh.y)/scale,(el.z-sh.z)*aspect/scale):null;
  const lower=hasMetric&&conf(we)>.40?sub(ww,we):null;
  const total=upper&&lower?len(upper)+len(lower):0;
  if(total>.34&&total<.94&&len(upper)>.10&&len(lower)>.10){
   // Stable anatomical scale, not a per-frame stretched arm.
   const previous=s.lengths[i];s.lengths[i]=old?previous+(total-previous)*.10:total;
  }
  const straight=upper&&lower?clamp((dot(unit(upper),unit(lower))-.88)/.11,0,1):0;
  s.arms[i]={wrist:w,shoulder:sh,delta:mirror(d),upper:upper?mirror(unit(upper)):null,straight,metric:hasMetric,confidence:Math.min(conf(sh),conf(w),hasMetric?conf(ww):.60),stamp};
 }
}
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
// Unlike the old palm-size helper, do not clamp edge-on projection to 0.58.
// A narrow palm is weak range evidence, not evidence of a receding wrist.
export function palmProjection(image,world,aspect){
 if(image?.length!==21||!image.every(valid))return null;
 const pairs=[[0,9],[5,17]];
 const apparent=pairs.reduce((s,[a,b])=>s+screenDist(image[a],image[b],aspect),0)/2;
 if(apparent<.0025)return null;
 if(world?.length!==21||!world.every(valid))return {apparent,length:null,projection:null};
 const length=pairs.reduce((s,[a,b])=>s+len(sub(world[a],world[b])),0)/2;
 if(length<.025||length>.19)return {apparent,length:null,projection:null};
 const projection=clamp(pairs.reduce((s,[a,b])=>s+screenDist(world[a],world[b],1),0)/2/length,.06,1);
 return {apparent,length,projection};
}
export function createSpatialHand(){return {palmLength:null,delta:null,motionDelta:null,velocity:v(),upper:null,stamp:-Infinity,quality:'waiting',lastDepth:null};}
export function resetSpatialHand(s,keepCalibration=false){
 const palmLength=keepCalibration?s.palmLength:null;Object.assign(s,createSpatialHand(),{palmLength});
}
function poseWeight(arm,wrist,frame,stamp){
 if(!arm||Math.abs(stamp-arm.stamp)>235)return 0;
 const error=screenDist(wrist,arm.wrist,frame.aspect)/Math.max(.028,frame.span);
 return clamp(1-error/.66,0,1)*clamp(1-Math.max(0,Math.abs(stamp-arm.stamp)-45)/190,0,1)*arm.confidence*(arm.metric?1:.50);
}
function normalizeReach(delta,body,i,reach,sensitivity){
 return limit(mul(delta,reach/Math.max(.34,body.lengths[i])*clamp(sensitivity,.65,1.5)),reach-.002);
}
export function poseSpatialReach(body,i,stamp,reach=1.13,sensitivity=1){
 const arm=body.arms[i];if(!arm||Math.abs(stamp-arm.stamp)>360)return null;
 return {delta:normalizeReach(arm.delta,body,i,reach,sensitivity),upper:arm.upper,quality:'body',stamp:arm.stamp};
}
export function observeSpatialHand(s,body,i,image,world,aspect,stamp,reach=1.13,sensitivity=1){
 if(!Number.isFinite(stamp)||stamp<=s.stamp)return false;
 const palm=palmProjection(image,world,aspect),frame=body.frame;
 if(!palm||!frame||Math.abs(stamp-frame.stamp)>850)return false;
 const wrist=image[0],shoulder=frame.shoulders[i],arm=body.arms[i];
 const pWeight=poseWeight(arm,wrist,frame,stamp);
 const dw=frame.worldShoulders;
 const correction=dw[0]&&dw[1]?dw[i].z-(dw[0].z+dw[1].z)*.5:0;
 const shoulderDistance=Math.max(.35,frame.distance+correction);
 const maxHuman=body.lengths[i]*1.03;
 const poseZ=arm&&Math.abs(stamp-arm.stamp)<235?clamp(arm.delta.z,-maxHuman,maxHuman):null;
 // Learn actual user's palm scale only from an aligned, confident pose.
 const canSize=palm.projection!==null&&palm.projection>.36;
 if(canSize&&pWeight>.65&&poseZ!==null&&Math.abs(stamp-arm.stamp)<65){
  const inferred=palm.apparent*Math.max(.2,shoulderDistance+poseZ)/(FOCAL*palm.projection);
  if(inferred>.035&&inferred<.16){
   if(s.palmLength===null)s.palmLength=inferred;
   else if(inferred/s.palmLength>.84&&inferred/s.palmLength<1.19)s.palmLength+=(inferred-s.palmLength)*.035;
  }
 }
 if(s.palmLength===null&&palm.length)s.palmLength=clamp(palm.length,.045,.135);
 let palmZ=null;
 if(canSize&&s.palmLength!==null){
  palmZ=clamp(FOCAL*s.palmLength*palm.projection/palm.apparent-shoulderDistance,-maxHuman,maxHuman);
 }
 let depth;
 if(poseZ!==null&&pWeight>.06&&palmZ!==null){
  const lag=Math.abs(stamp-arm.stamp);
  const disagreement=Math.abs(poseZ-palmZ);
  // A fresh palm range change must not wait for a slower full-body frame.
  const lagDiscount=disagreement>.09?clamp(1-Math.max(0,lag-30)/100,.12,1):1;
  const w=clamp(pWeight*.96*lagDiscount,.05,.90);
  depth=poseZ*w+palmZ*(1-w);
 }else if(poseZ!==null&&pWeight>.12)depth=poseZ;
 else if(palmZ!==null)depth=palmZ;
 else if(s.lastDepth!==null)depth=s.lastDepth;
 else if(poseZ!==null)depth=poseZ;
 else depth=0;
 // Reproject the observed fingertip/wrist ray at the estimated depth.
 // Perspective correction matters for arms extended straight at the camera.
 const wristDistance=Math.max(.18,shoulderDistance+depth);
 const dx=-aspect*((wrist.x-.5)*wristDistance-(shoulder.x-.5)*shoulderDistance)/FOCAL;
 const dy=-((wrist.y-.5)*wristDistance-(shoulder.y-.5)*shoulderDistance)/FOCAL;
 let d=v(dx,dy,depth);
 // The detailed camera wrist is authoritative in x/y. A closely aligned
 // metric body estimate only corrects small perspective/calibration error.
 if(arm&&pWeight>.35){
  const f=pWeight*.22;d.x+=(arm.delta.x-d.x)*f;d.y+=(arm.delta.y-d.y)*f;
 }
 let target=normalizeReach(d,body,i,reach,sensitivity);
 // Locomotion uses this unsnapped wrist observation, never the visual
 // straight-arm reconstruction or extrapolated render position.
 s.motionDelta={...target};
 // Strongly aligned, extended observations retain full anatomical reach.
 if(arm&&pWeight>.68&&arm.straight>.72&&len(target)>reach*.67){
  const extent=Math.max(len(target),reach*(.92+.075*arm.straight));
  target=mul(unit(target),Math.min(reach-.002,extent));
 }
 const dt=clamp((stamp-s.stamp)/1000,.008,.20),fresh=s.delta&&stamp-s.stamp<360;
 if(fresh){
  const gap=len(sub(target,s.delta)),rate=clamp(20+gap/dt*20,20,80);
  const previous=s.delta;s.delta=mix(previous,target,1-Math.exp(-rate*dt));
  const velocity=limit(mul(sub(s.delta,previous),1/dt),6.5);
  s.velocity=mix(s.velocity,velocity,1-Math.exp(-dt*35));
 }else{s.delta=target;s.velocity=v();}
 s.upper=arm&&Math.abs(stamp-arm.stamp)<240?arm.upper:null;
 s.stamp=stamp;s.lastDepth=depth;
 s.quality=pWeight>.43&&palmZ!==null?'fused':pWeight>.28?'pose-depth':palmZ!==null?'palm-depth':'estimated';
 return true;
}
// Modest, bounded prediction only while the observation is truly fresh.
// A missing hand never keeps moving indefinitely or reuses the opposite hand.
export function sampleSpatialHand(s,body,i,now,reach=1.13,sensitivity=1,observed=true){
 const pose=poseSpatialReach(body,i,now,reach,sensitivity),age=now-s.stamp;
 if(!s.delta||age>650)return pose;
 if(observed&&age<=180){
  const prediction=clamp(age/1000,0,.035)*clamp(1-Math.max(0,age-90)/90,0,1);
  return {delta:limit(add(s.delta,limit(mul(s.velocity,prediction),.075)),reach-.002),upper:s.upper??pose?.upper,quality:s.quality,stamp:s.stamp};
 }
 if(pose){const f=clamp((age-60)/190,0,1);return {delta:mix(s.delta,pose.delta,f),upper:pose.upper??s.upper,quality:f>.5?'body':s.quality,stamp:Math.max(s.stamp,pose.stamp)};}
 if(age<350)return {delta:s.delta,upper:s.upper,quality:'held',stamp:s.stamp};
 return null;
}
// Raw anatomical wrist anchors can safely identify crossed hands even when
// shoulders occupy a small part of the image. Ambiguous overlap returns
// null so the caller can maintain temporal identity rather than swap arms.
export function matchSpatialHands(body,landmarks,stamp,aspect){
 const frame=body.frame,arms=body.arms;
 if(!frame||Math.abs(stamp-frame.stamp)>135||!arms.every(a=>a&&Math.abs(stamp-a.stamp)<135&&a.confidence>.46))return null;
 const detections=(landmarks||[]).filter(a=>a?.length===21&&valid(a[0])).slice(0,2);
 const scale=Math.max(.028,frame.span);
 if(screenDist(arms[0].wrist,arms[1].wrist,aspect)<Math.max(.012,scale*.17))return null;
 const cost=(d,i)=>screenDist(d[0],arms[i].wrist,aspect)/scale;
 if(detections.length===1){
  const a=cost(detections[0],0),b=cost(detections[0],1);
  if(Math.min(a,b)>.72||Math.abs(a-b)<.19)return null;
  return a<b?[detections[0],null]:[null,detections[0]];
 }
 if(detections.length!==2)return null;
 const [a,b]=detections,straight=cost(a,0)+cost(b,1),cross=cost(a,1)+cost(b,0);
 if(Math.abs(straight-cross)<.22)return null;
 const ordered=straight<cross?[a,b]:[b,a];
 return ordered.every((d,i)=>cost(d,i)<.80)?ordered:null;
}
