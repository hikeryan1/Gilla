// Convert camera AI samples into a consistent shoulder-relative motion frame.
// Use the original image coordinates after crop restoration, not renderer
// transforms. At long distance, do not clamp real shoulder width to a
// near-camera minimum: that makes gestures artificially tiny.
import {palmSize,worldPalmMetrics} from './tracking-core.js?v=0.8.3';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const good=(p,minimum=.40)=>p&&Number.isFinite(p.x+p.y+p.z)&&Math.min(p.visibility??1,p.presence??1)>=minimum&&p.x>=-.03&&p.x<=1.03&&p.y>=-.03&&p.y<=1.03;
export function motionFrame(points,world,aspect,stamp,previous=null){
 const a=points?.[11],b=points?.[12];if(!good(a)||!good(b))return previous;
 const span=Math.hypot((a.x-b.x)*aspect,a.y-b.y);
 if(span<.028||span>.95)return previous;
 const wa=world?.[11],wb=world?.[12];
 const metric=wa&&wb&&Number.isFinite(wa.x+wa.y+wa.z+wb.x+wb.y+wb.z)?Math.hypot(wa.x-wb.x,wa.y-wb.y,wa.z-wb.z):.38;
 const scale=previous&&stamp-previous.stamp<600?previous.span+(span-previous.span)*.62:span;
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:scale,rawSpan:span,metricWidth:clamp(metric,.18,.75),stamp,aspect};
}
export function motionHandSample(image,world,frame,aspect,stamp,pose=null,extra={}){
 if(image?.length!==21||!image.every(p=>Number.isFinite(p.x+p.y+p.z)))return null;
 const wrist=image[0],apparent=palmSize(image,aspect);
 if(apparent<.0025)return null;
 const calibrated=!!frame&&Math.abs(stamp-frame.stamp)<=620;
 const width=calibrated?Math.max(.028,frame.span):1;
 const metrics=worldPalmMetrics(world);
 const size=apparent/Math.max(.40,metrics?.projection??1);
 const depth=-Math.log(Math.max(.001,size/width));
 // If shoulders truly disappear, palm depth still supports a backward
 // push, but do not infer jump height or vertical propulsion from an
 // arbitrary screen position.
 const height=calibrated?(frame.y-wrist.y)/width:-.26;
 const x=calibrated?(frame.x-wrist.x)*aspect*.74/width:(.5-wrist.x)*aspect*3;
 return {x,height,depth,calibrated,space:calibrated?'body':'image',
  poseDepth:pose?.depth,poseStamp:pose?.stamp,...extra,stamp};
}
export function motionPoseSamples(points,world,frame,aspect,stamp){
 if(!frame||Math.abs(stamp-frame.stamp)>180)return [null,null];
 return [0,1].map(i=>{
  const wr=points?.[15+i],sh=points?.[11+i];
  if(!good(wr,.38)||!good(sh,.40))return null;
  const w=world?.[15+i],s=world?.[11+i];
  const depth=w&&s&&Number.isFinite(w.z+s.z)&&Math.min(w.visibility??1,w.presence??1,s.visibility??1,s.presence??1)>=.35?(w.z-s.z)*.46/frame.metricWidth:(wr.z-sh.z)*aspect/Math.max(.028,frame.span)*.46;
  if(!Number.isFinite(depth))return null;
  return {x:(frame.x-wr.x)*aspect*.74/frame.span,height:(frame.y-wr.y)/frame.span,depth,space:'pose',calibrated:true,stamp};
 });
}
