// A coherent, calibrated 21-point hand skeleton. Metric landmarks establish
// depth and bone lengths; the visible image corrects projected direction.
import {palmProjection} from './spatial-hand-core.js?v=0.8.2';
const parents=[-1,0,1,2,3,0,5,6,7,0,9,10,11,0,13,14,15,0,17,18,19];
const v=(x=0,y=0,z=0)=>({x,y,z});
const sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const len=p=>Math.hypot(p.x,p.y,p.z);
const mul=(a,k)=>v(a.x*k,a.y*k,a.z*k);
const add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z);
const unit=p=>mul(p,1/Math.max(.000001,len(p)));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const valid=p=>p&&Number.isFinite(p.x+p.y+p.z);
export function createNaturalHand(){return {points:null,lengths:Array(21).fill(null),metricKnown:Array(21).fill(false),stamp:-Infinity,metric:false};}
export function updateNaturalHand(s,image,world,aspect=4/3,stamp=0){
 if(stamp<=s.stamp||image?.length!==21||!image.every(valid))return false;
 const palm=palmProjection(image,world,aspect);if(!palm)return false;
 const size=.093;
 const normalize=(pts,k,a)=>pts.map(p=>v((pts[0].x-p.x)*k*a,(pts[0].y-p.y)*k,(p.z-pts[0].z)*k*a));
 // A palm seen edge-on has less projected area, not longer fingers.
 const projection=palm.projection??1;
 const imagePoints=normalize(image,size*clamp(projection,.26,1)/palm.apparent,aspect);
 let metricPoints=palm.length?normalize(world,size/palm.length,1):null;
 if(metricPoints&&parents.some((j,i)=>i>0&&(len(sub(metricPoints[i],metricPoints[j]))<.004||len(sub(metricPoints[i],metricPoints[j]))>(j===0?.16:.085))))metricPoints=null;
 const metric=!!metricPoints;
 if(metric){
  // Align the palm plane (not the fingers) to the visibly measured rotation.
  let dot=0,cross=0;
  for(const i of [5,9,13,17]){const a=metricPoints[i],b=imagePoints[i];dot+=a.x*b.x+a.y*b.y;cross+=a.x*b.y-a.y*b.x;}
  const angle=Math.atan2(cross,dot),c=Math.cos(angle),t=Math.sin(angle);
  metricPoints=metricPoints.map(p=>v(p.x*c-p.y*t,p.x*t+p.y*c,p.z));
 }
 const dt=clamp((stamp-s.stamp)/1000,.01,.20),fresh=s.points&&stamp-s.stamp<350;
 const points=[v()];
 for(let i=1;i<21;i++){
  const j=parents[i],a=sub(imagePoints[i],imagePoints[j]),b=metric?sub(metricPoints[i],metricPoints[j]):null;
  const max=j===0?.12:.058,measured=clamp(len(b??a),.008,max);
  let length=s.lengths[i];
  if(length===null||metric&&!s.metricKnown[i])length=measured;
  // Only trustworthy 3D segments can adjust the learned length.
  else if(metric&&measured/length>.86&&measured/length<1.16)length+=(measured-length)*.035;
  s.lengths[i]=length;if(metric)s.metricKnown[i]=true;
  let direction=unit(b??a);
  if(metric){
   const ap=Math.hypot(a.x,a.y),bp=Math.hypot(b.x,b.y);
   if(ap>length*.25&&bp>length*.22){
    const ax=a.x/ap,ay=a.y/ap,bx=b.x/bp,by=b.y/bp,agreement=ax*bx+ay*by;
    // Retain metric flexion/depth. Correct image-plane angles only when
    // the bone is visibly projected and both estimates agree in direction.
    if(agreement>-.2){
     const weight=clamp(.28*ap/Math.max(.01,length),.10,.42);
     const px=bx+(ax-bx)*weight,py=by+(ay-by)*weight,pn=Math.max(.001,Math.hypot(px,py));
     direction=unit(v(px/pn*bp,py/pn*bp,b.z));
    }
   }
  }
  if(fresh){
   const old=unit(sub(s.points[i],s.points[j])),change=len(sub(direction,old));
   const f=1-Math.exp(-dt*clamp(28+change*42,28,90));
   const blend=add(mul(old,1-f),mul(direction,f));if(len(blend)>.001)direction=unit(blend);
  }
  if(len(direction)<.01)direction=fresh?unit(sub(s.points[i],s.points[j])):v(0,.98,-.05);
  points[i]=add(points[j],mul(direction,length));
 }
 s.points=points;s.stamp=stamp;s.metric=metric;return true;
}
export function sampleNaturalHand(s,now){return s.points&&now-s.stamp<700?s.points:null;}
