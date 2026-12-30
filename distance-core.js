// Phone-side adaptive reframing. Crop the actual source pixels before inference,
// then restore all image landmarks to the original sensor coordinate space.
import {FULL_FRAME,isFullFrame,pixelRegion} from './range-core.js?v=0.7.4';
export {FULL_FRAME,isFullFrame,pixelRegion};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const good=p=>p&&Number.isFinite(p.x+p.y+p.z)&&Math.min(p.visibility??1,p.presence??1)>=.38&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
const fit=(lo,hi,min)=>{const size=clamp(Math.max(hi-lo,min),0,1);return [clamp((lo+hi-size)/2,0,1-size),size];};
const inside=(p,r,pad)=>p.x>=r.x+pad&&p.x<=r.x+r.w-pad&&p.y>=r.y+pad&&p.y<=r.y+r.h-pad;
export function createDistanceState(){return {pose:null,stamp:-Infinity,regions:{hand:null,pose:null},lastFull:{hand:-Infinity,pose:-Infinity},distant:false};}
export function rememberPose(s,points,stamp,aspect){
 if(!Array.isArray(points)||!good(points[11])||!good(points[12])||!good(points[23])||!good(points[24]))return false;
 const a=points[11],b=points[12],h=points[23],j=points[24],span=Math.hypot((a.x-b.x)*aspect,a.y-b.y);
 const torso=Math.abs((h.y+j.y-a.y-b.y)/2);
 if(span<.023||torso<.025)return false;
 s.pose={points,span,torso,cx:(a.x+b.x+h.x+j.x)/4,cy:(a.y+b.y)/2,hy:(h.y+j.y)/2,aspect};
 s.stamp=stamp;s.distant=s.distant?span<.31:span<.25;return true;
}
export function detectionRegion(s,kind,now,count=0){
 const full=()=>{s.lastFull[kind]=now;return FULL_FRAME;};
 const p=s.pose;
 if(!p||now-s.stamp>650){
  s.regions[kind]=null;
  // If the distant pose is initially too small to acquire, alternate broad
  // search and a center magnification. Never retain an old person's crop.
  if(kind==='pose'&&now-s.lastFull[kind]<500)return {x:.18,y:.05,w:.64,h:.90};
  return full();
 }
 if(!s.distant){s.regions[kind]=null;return full();}
 const need=kind==='pose'?4:2;
 if(count<need&&now-s.lastFull[kind]>(kind==='pose'?1100:750))return full();
 const {span,torso,cx,cy,hy,aspect,points}=p;
 const ids=kind==='hand'?[11,12,13,14,15,16,19,20]:[0,11,12,13,14,15,16,23,24,25,26,27,28,29,30,31,32];
 const anchors=ids.map(i=>points[i]).filter(good);
 // Pad for reaching hands and knees that are temporarily occluded.
 const px=Math.max(.025,span*.28/aspect),py=Math.max(.025,torso*.22);
 const dx=span*(kind==='hand'?1.65:1.35)/aspect;
 const left=Math.min(cx-dx,...anchors.map(q=>q.x-px)),right=Math.max(cx+dx,...anchors.map(q=>q.x+px));
 const top=Math.min(cy-torso*(kind==='hand'?1.15:1.05),...anchors.map(q=>q.y-py));
 const bottom=Math.max(kind==='hand'?hy+torso*.3:hy+torso*1.75,...anchors.map(q=>q.y+py));
 const [x,w]=fit(left,right,kind==='hand'?.22:.28),[y,h]=fit(top,bottom,kind==='hand'?.24:.37);
 const r={x,y,w,h},old=s.regions[kind];
 if(old&&anchors.every(q=>inside(q,old,.012))&&Math.abs(old.x-x)+Math.abs(old.y-y)<.055&&Math.abs(old.w-w)+Math.abs(old.h-h)<.12)return old;
 s.regions[kind]=r;return r.w>.97&&r.h>.97?full():r;
}
export function restorePoints(points,region){
 if(!Array.isArray(points)||isFullFrame(region))return points||[];
 return points.map(p=>({...p,x:region.x+p.x*region.w,y:region.y+p.y*region.h,z:p.z*region.w}));
}
export function restoreDetection(kind,result,region){
 if(isFullFrame(region))return result;
 return kind==='hand'?{...result,multiHandLandmarks:(result.multiHandLandmarks||[]).map(p=>restorePoints(p,region))}:{...result,landmarks:restorePoints(result.landmarks,region)};
}
