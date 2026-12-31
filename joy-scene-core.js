// Low-cost scene registration and component history. All coordinates are local
// to the frame. IDs belong to components, not positions or handedness.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const hueError=(a,b)=>Math.min(Math.abs(a.h-b.h),1-Math.abs(a.h-b.h));
const sizeError=(a,b)=>Math.abs(Math.log(a.area/b.area));
const shapeError=(a,b)=>Math.abs(Math.log(a.aspect/b.aspect));
const noShift={x:0,y:0,known:false};
// Match high-contrast, non-controller texture in the previous image to the
// current image. Gradient signatures resist uniform exposure changes.
export function estimateSceneShift(prev,now,w,h){
 const lum=(a,i)=>(a[i*4]*3+a[i*4+1]*6+a[i*4+2])/10;
 const signature=(a,x,y)=>{const i=y*w+x;return [lum(a,i+2)-lum(a,i-2),lum(a,i+2*w)-lum(a,i-2*w)];};
 const points=[],radius=12,step=Math.max(9,Math.floor(Math.min(w,h)/15));
 for(let y=radius+3;y<h-radius-3;y+=step)for(let x=radius+3;x<w-radius-3;x+=step){
  const i=(y*w+x)*4,r=prev[i],g=prev[i+1],b=prev[i+2],hi=Math.max(r,g,b);
  if(hi-Math.min(r,g,b)>Math.max(27,hi*.28))continue;
  const [gx,gy]=signature(prev,x,y);
  if(Math.abs(gx)+Math.abs(gy)>23)points.push({x,y,gx,gy});
 }
 if(points.length<7)return noShift;
 let best=null,zero=null;
 function cost(dx,dy){
  let good=0,total=0;
  for(const p of points){
   const [gx,gy]=signature(now,p.x+dx,p.y+dy);
   const err=Math.abs(gx-p.gx)+Math.abs(gy-p.gy);
   if(err<22)good++;
   total+=Math.min(100,err);
  }
  const result={dx,dy,good,score:total/points.length+(Math.abs(dx)+Math.abs(dy))*.035};
  if(!best||result.score<best.score)best=result;
  return result;
 }
 zero=cost(0,0);
 for(let dy=-radius;dy<=radius;dy+=2)for(let dx=-radius;dx<=radius;dx+=2)cost(dx,dy);
 const seed=best;
 for(let dy=Math.max(-radius,seed.dy-1);dy<=Math.min(radius,seed.dy+1);dy++)for(let dx=Math.max(-radius,seed.dx-1);dx<=Math.min(radius,seed.dx+1);dx++)cost(dx,dy);
 // Ambiguous or poorly registered frames do not imply camera motion.
 if(best.good<points.length*.52||best.score>38)return noShift;
 if(best.dx||best.dy){if(zero.score-best.score<4)return {x:0,y:0,known:true};}
 return {x:best.dx/w,y:best.dy/h,known:true};
}
export function createSceneHistory(){
 let old=[],nextId=1;
 return function annotate(candidates,shift=noShift){
  const pairs=[];
  for(let i=0;i<candidates.length;i++)for(let j=0;j<old.length;j++){
   const c=candidates[i],p=old[j];
   if(c.family!==p.family||hueError(c,p)>.085||Math.abs(c.s-p.s)>.32||sizeError(c,p)>1.15||shapeError(c,p)>1.1)continue;
   const d=distance(c,{x:p.x+shift.x,y:p.y+shift.y});
   // Static patches should not teleport onto a nearby moving object.
   const gate=p.staticFrames>=2?.085:.19;
   if(d>gate||p.missed&&d>.075)continue;
   pairs.push({i,j,cost:d+sizeError(c,p)*.045+shapeError(c,p)*.035+hueError(c,p)*.15+(p.missed??0)*.018});
  }
  pairs.sort((a,b)=>a.cost-b.cost);
  const linked=new Map(),used=new Set();
  for(const {i,j} of pairs)if(!linked.has(i)&&!used.has(j)){linked.set(i,old[j]);used.add(j);}
  const current=candidates.map((c,i)=>{
   const p=linked.get(i),relative=p?distance(c,{x:p.x+shift.x,y:p.y+shift.y}):0;
   const moved=!!p&&relative>=.003&&c.motion>=.012;
   const stationary=!!p&&relative<.0035&&sizeError(c,p)<.20;
   const staticFrames=stationary?Math.min(20,(p.staticFrames??0)+1):0;
   // A recently stable scene patch remains a poor candidate even under
   // slight centroid/lighting jitter. Actual movement can clear the flag.
   const anchor=p?.background?{x:p.anchorX+shift.x,y:p.anchorY+shift.y}:{x:c.x,y:c.y};
   const background=staticFrames>=2||!!p?.background&&distance(c,anchor)<.012;
   const anchorX=background?(p?.background?anchor.x:c.x):c.x,anchorY=background?(p?.background?anchor.y:c.y):c.y;
   return {...c,componentId:p?.componentId??nextId++,sceneShiftX:shift.x,sceneShiftY:shift.y,sceneKnown:shift.known,relativeMotion:relative,independentMotion:moved&&!background,staticFrames,background,anchorX,anchorY,missed:0};
  });
  old=[...current,...old.filter((p,j)=>!used.has(j)&&(p.missed??0)<5).map(p=>({...p,x:p.x+shift.x,y:p.y+shift.y,anchorX:p.anchorX+shift.x,anchorY:p.anchorY+shift.y,missed:(p.missed??0)+1}))];
  return current;
 };
}
