// Retarget the entire visible body about its shoulder centre. Prefer metric
// landmarks for depth; never create a missing limb observation.
const good=p=>p&&Number.isFinite(p.x+p.y+p.z)&&Math.min(p.visibility??1,p.presence??1)>=.40;
const avg=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});
const len=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function fullBodyPoints(image,world,aspect=4/3){
 if(!good(image?.[11])||!good(image?.[12]))return null;
 const sc=avg(image[11],image[12]),span=Math.max(.045,Math.hypot((image[11].x-image[12].x)*aspect,image[11].y-image[12].y));
 const metric=good(world?.[11])&&good(world?.[12])&&len(world[11],world[12])>.12;
 const wc=metric?avg(world[11],world[12]):null,ms=metric?clamp(.44/len(world[11],world[12]),.65,1.65):0;
 const scale=.44/span;
 return Array.from({length:33},(_,i)=>{
  const p=image[i],w=world?.[i];if(!good(p))return null;
  if(metric&&good(w))return {x:clamp(-(w.x-wc.x)*ms,-2,2),y:clamp(-(w.y-wc.y)*ms-.40,-2.1,.7),z:clamp((w.z-wc.z)*ms,-1.6,1.6)};
  return {x:clamp((sc.x-p.x)*aspect*scale,-2,2),y:clamp((sc.y-p.y)*scale-.40,-2.1,.7),z:clamp((p.z-sc.z)*aspect*scale,-1.6,1.6)};
 });
}
export function torsoLean(points){
 if(!points||![11,12,23,24].every(i=>points[i]))return {x:0,z:0};
 const s=avg(points[11],points[12]),h=avg(points[23],points[24]);
 return {x:clamp((s.x-h.x)*.65,-.35,.35),z:clamp((s.z-h.z)*.55,-.28,.28)};
}
