// Retain the measured three-dimensional hand as one coherent skeleton.
// Uniform scale and a camera-plane rotation preserve the finger proportions.
import {palmSize,worldPalmMetrics} from './tracking-core.js?v=0.7.7';
const parents=[-1,0,1,2,3,0,5,6,7,0,9,10,11,0,13,14,15,0,17,18,19];
const v=(x=0,y=0,z=0)=>({x,y,z});
const sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const len=p=>Math.hypot(p.x,p.y,p.z);
const mul=(a,k)=>v(a.x*k,a.y*k,a.z*k);
const add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const valid=p=>p&&Number.isFinite(p.x+p.y+p.z);
export function createNaturalHand(){return {points:null,stamp:-Infinity,metric:false};}
export function updateNaturalHand(s,image,world,aspect=4/3,stamp=0){
 if(stamp<=s.stamp||image?.length!==21||!image.every(valid))return false;
 const apparent=palmSize(image,aspect);if(apparent<.003)return false;
 const wm=worldPalmMetrics(world),size=.093;
 const normalize=(pts,k,a)=>pts.map(p=>v((pts[0].x-p.x)*k*a,(pts[0].y-p.y)*k,(p.z-pts[0].z)*k*a));
 const imagePoints=normalize(image,size/apparent,aspect);
 let points=wm?normalize(world,size/wm.length,1):null;
 // If a metric skeleton is implausible, use the camera silhouette instead.
 if(points&&parents.some((j,i)=>i>0&&(len(sub(points[i],points[j]))<.004||len(sub(points[i],points[j]))>.16)))points=null;
 const metric=!!points;
 if(points){
  let dot=0,cross=0;
  for(const i of [5,9,13,17,8,12,16,20]){const a=points[i],b=imagePoints[i];dot+=a.x*b.x+a.y*b.y;cross+=a.x*b.y-a.y*b.x;}
  const angle=Math.atan2(cross,dot),c=Math.cos(angle),t=Math.sin(angle);
  points=points.map(p=>v(p.x*c-p.y*t,p.x*t+p.y*c,p.z));
 }else{
  points=imagePoints.map(p=>({...p}));
  // Poor monocular depth is not allowed to stretch a finger out of shape.
  for(let i=1;i<21;i++){const j=parents[i],q=sub(imagePoints[i],imagePoints[j]),max=j===0?.12:.058;points[i]=add(points[j],mul(q,Math.min(1,max/Math.max(.001,len(q)))));}
 }
 if(s.points&&stamp-s.stamp<300&&metric===s.metric){
  const dt=clamp((stamp-s.stamp)/1000,.012,.2);
  const out=[v()];
  for(let i=1;i<21;i++){
   const j=parents[i],a=sub(s.points[i],s.points[j]),b=sub(points[i],points[j]),l=len(b);
   const f=1-Math.exp(-dt*clamp(38+len(sub(a,b))*650,38,85));
   let direction=add(mul(a,1-f),mul(b,f));if(len(direction)<.001)direction=b;
   // Smooth direction, not the joint positions: no shrinking during rotation.
   out[i]=add(out[j],mul(direction,((1-f)*len(a)+f*l)/Math.max(.001,len(direction))));
  }
  points=out;
 }
 s.points=points;s.stamp=stamp;s.metric=metric;return true;
}
export function sampleNaturalHand(s,now){return s.points&&now-s.stamp<700?s.points:null;}
