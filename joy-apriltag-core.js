// Focused AprilTag tag16h5 detector for the two official controller markers.
// The 8x8 bitmaps are the exact AprilRobotics pre-generated tags 0 and 1:
// https://github.com/AprilRobotics/apriltag-imgs/tree/master/tag16h5
// This is a local JS detector, not the full AprilTag 3 native implementation.
export const TAGS={
 left:{id:0,rows:['11111111','10000001','10001001','10001101','10000101','10101101','10000001','11111111']},
 right:{id:1,rows:['11111111','10000001','10001001','10111001','10101001','10010101','10000001','11111111']}
};
export const TAG_BLACK_SIZE_MM=21;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const area2=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function hull(points){
 points.sort((a,b)=>a.x-b.x||a.y-b.y);
 const lower=[],upper=[];
 for(const p of points){while(lower.length>1&&area2(lower.at(-2),lower.at(-1),p)<=0)lower.pop();lower.push(p);}
 for(let i=points.length-1;i>=0;i--){const p=points[i];while(upper.length>1&&area2(upper.at(-2),upper.at(-1),p)<=0)upper.pop();upper.push(p);}
 return lower.slice(0,-1).concat(upper.slice(0,-1));
}
function quadFromHull(points){
 const polygon=hull(points);
 if(polygon.length<4)return null;
 // Remove small corners caused by pixel stair steps; preserve the four
 // dominant convex corners of the black border.
 while(polygon.length>4){
  let best=Infinity,index=0;
  for(let i=0;i<polygon.length;i++){
   const cost=Math.abs(area2(polygon[(i+polygon.length-1)%polygon.length],polygon[i],polygon[(i+1)%polygon.length]));
   if(cost<best){best=cost;index=i;}
  }
  polygon.splice(index,1);
 }
 let start=0;
 for(let i=1;i<4;i++)if(polygon[i].x+polygon[i].y<polygon[start].x+polygon[start].y)start=i;
 const q=Array.from({length:4},(_,i)=>polygon[(start+i)%4]);
 const edges=q.map((p,i)=>Math.hypot(p.x-q[(i+1)%4].x,p.y-q[(i+1)%4].y));
 const a=Math.abs(q.reduce((sum,p,i)=>{const n=q[(i+1)%4];return sum+p.x*n.y-p.y*n.x;},0))/2;
 if(a<120||Math.min(...edges)<9||Math.max(...edges)/Math.min(...edges)>4)return null;
 return {q,a};
}
// Project a unit square through the measured quadrilateral.
export function quadProjector(q){
 const [p0,p1,p2,p3]=q;
 const dx1=p1.x-p2.x,dx2=p3.x-p2.x,dx3=p0.x-p1.x+p2.x-p3.x;
 const dy1=p1.y-p2.y,dy2=p3.y-p2.y,dy3=p0.y-p1.y+p2.y-p3.y;
 const d=dx1*dy2-dx2*dy1;
 if(Math.abs(d)<1e-6)return null;
 const g=(dx3*dy2-dx2*dy3)/d,h=(dx1*dy3-dx3*dy1)/d;
 const a=p1.x-p0.x+g*p1.x,b=p3.x-p0.x+h*p3.x,c=p0.x;
 const e=p1.y-p0.y+g*p1.y,f=p3.y-p0.y+h*p3.y,j=p0.y;
 const project=(u,v)=>({x:(a*u+b*v+c)/(g*u+h*v+1),y:(e*u+f*v+j)/(g*u+h*v+1)});
 return {project,a,b,c,e,f,j,g,h};
}
const rotate=rows=>Array.from({length:8},(_,y)=>Array.from({length:8},(_,x)=>rows[7-x][y]).join(''));
const patterns=Object.entries(TAGS).flatMap(([side,t])=>{let rows=t.rows;return Array.from({length:4},(_,rotation)=>{const p={side,id:t.id,rotation,rows};rows=rotate(rows);return p;});});
const average=arr=>arr.reduce((a,b)=>a+b,0)/arr.length;
// Integer luminance samples and a small cell-interior average avoid aliasing.
function decode(gray,w,h,shape,rect){
 const hp=quadProjector(shape.q);if(!hp)return null;
 const {project}=hp;
 const sample=(u,v)=>{
  let total=0;
  for(const [du,dv] of [[0,0],[-.12,0],[.12,0],[0,-.12],[0,.12]]){
   const p=project((u+du)/6,(v+dv)/6),x=Math.round(p.x),y=Math.round(p.y);
   if(x<rect.x*w||y<rect.y*h||x>= (rect.x+rect.w)*w||y>=(rect.y+rect.h)*h)return NaN;
   total+=gray[y*w+x];
  }
  return total/5;
 };
 const v=Array.from({length:8},(_,y)=>Array.from({length:8},(_,x)=>sample(x-.5,y-.5)));
 if(v.some(row=>row.some(x=>!Number.isFinite(x))))return null;
 const white=[],black=[];
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  if(!x||!y||x===7||y===7)white.push(v[y][x]);
  else if(x===1||y===1||x===6||y===6)black.push(v[y][x]);
 }
 const light=average(white),dark=average(black),contrast=light-dark,threshold=(light+dark)*.5;
 if(contrast<42||white.filter(x=>x>threshold).length<26||black.filter(x=>x<threshold).length<19)return null;
 // Exact code matching on all 16 payload cells. Reject ambiguous/mirrored
 // patterns and other IDs; no arbitrary colored objects can qualify.
 const match=patterns.filter(p=>{
  for(let y=2;y<6;y++)for(let x=2;x<6;x++)if((v[y][x]>threshold)!==(p.rows[y][x]==='1'))return false;
  return true;
 });
 if(match.length!==1)return null;
 const {side,id,rotation}=match[0],center=project(.5,.5),q=shape.q;
 const corners=Array.from({length:4},(_,i)=>q[(i+rotation)%4]);
 const roll=Math.atan2(corners[1].y-corners[0].y,corners[1].x-corners[0].x);
 // Approximate depth from a square's homography, allowing for foreshortening.
 // Camera intrinsics are estimated, so absolute metric depth is illustrative.
 const focal=Math.max(w*rect.w,h*rect.h)*.88,cx=(rect.x+rect.w*.5)*w,cy=(rect.y+rect.h*.5)*h;
 const n1=Math.hypot((hp.a-cx*hp.g)/focal,(hp.e-cy*hp.g)/focal,hp.g);
 const n2=Math.hypot((hp.b-cx*hp.h)/focal,(hp.f-cy*hp.h)/focal,hp.h);
 const apparent=focal*(n1+n2)/2,depth=TAG_BLACK_SIZE_MM/1000*focal/Math.max(1,apparent);
 // Apparent area of the untilted marker, compatible with relative-depth
 // controls. Keep the raw quadrilateral box for the debug overlay.
 const xs=q.map(p=>p.x),ys=q.map(p=>p.y);
 return {tagId:id,side,x:center.x/w,y:center.y/h,area:apparent*apparent/(w*h),rawArea:shape.a/(w*h),roll,depthMeters:depth,rotation,confidence:clamp(.7+contrast/850,.7,.98),corners:corners.map(p=>({x:p.x/w,y:p.y/h})),box:{x:Math.min(...xs)/w,y:Math.min(...ys)/h,w:(Math.max(...xs)-Math.min(...xs))/w,h:(Math.max(...ys)-Math.min(...ys))/h}};
}
function otsu(hist,n){
 let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];
 let count=0,accum=0,best=-1,threshold=105;
 for(let i=0;i<255;i++){
  count+=hist[i];accum+=i*hist[i];if(!count||count===n)continue;
  const diff=accum/count-(sum-accum)/(n-count),score=count*(n-count)*diff*diff;
  if(score>best){best=score;threshold=i;}
 }
 return clamp(threshold+12,25,205);
}
export function createAprilScanner(w,h){
 const n=w*h,gray=new Uint8Array(n),mask=new Uint8Array(n),queue=new Int32Array(n),ends=new Int32Array(n),hist=new Uint32Array(256),integral=new Uint32Array((w+1)*(h+1));
 const minRow=new Int32Array(h),maxRow=new Int32Array(h),rowStamp=new Uint32Array(h);
 const radius=Math.max(10,Math.round(Math.min(w,h)*.055)),x0=new Int32Array(w),x1=new Int32Array(w),inverseWidth=new Float32Array(w);
 for(let x=0;x<w;x++){x0[x]=Math.max(0,x-radius);x1[x]=Math.min(w,x+radius+1);inverseWidth[x]=1/(x1[x]-x0[x]);}
 let component=0;
 const defaultRect={x:0,y:0,w:1,h:1};
 return function scan(rgba,rect=defaultRect){
  if(rgba.length!==n*4)return [];
  hist.fill(0);
  for(let i=0;i<n;i++){const j=i*4,v=(rgba[j]*77+rgba[j+1]*150+rgba[j+2]*29)>>8;gray[i]=v;hist[v]++;}
  const detected=new Map();
  function run(threshold,adaptive=false){
   mask.fill(0);
   if(adaptive){
    const stride=w+1;integral.fill(0);
    for(let y=0;y<h;y++){let sum=0;for(let x=0;x<w;x++){sum+=gray[y*w+x];integral[(y+1)*stride+x+1]=integral[y*stride+x+1]+sum;}}
    for(let y=0;y<h;y++){
     const y0=Math.max(0,y-radius),y1=Math.min(h,y+radius+1),top=y0*stride,bottom=y1*stride,invHeight=1/(y1-y0),offset=y*w;
     for(let x=0;x<w;x++){
      const mean=(integral[bottom+x1[x]]-integral[top+x1[x]]-integral[bottom+x0[x]]+integral[top+x0[x]])*inverseWidth[x]*invHeight;
      mask[offset+x]=gray[offset+x]<Math.min(215,mean-16)?1:0;
     }
    }
   }else for(let i=0;i<n;i++)mask[i]=gray[i]<threshold?1:0;
   // Traverse horizontal spans rather than enqueueing every dark pixel.
   // This retains the same 4-connected components and full-frame ID checks,
   // but large dark backgrounds no longer dominate the scanner.
   let head=0,tail=0,pixels=0,minX=w,minY=h,maxX=0,maxY=0;
   function enqueue(seed,y){
    const base=y*w;let left=seed,right=seed;
    while(left>base&&mask[left-1])left--;
    while(right<base+w-1&&mask[right+1])right++;
    mask.fill(0,left,right+1);queue[tail]=left;ends[tail++]=right;
    const lx=left-base,rx=right-base;
    pixels+=right-left+1;minX=Math.min(minX,lx);maxX=Math.max(maxX,rx);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    if(rowStamp[y]!==component){rowStamp[y]=component;minRow[y]=lx;maxRow[y]=rx;}
    else{minRow[y]=Math.min(minRow[y],lx);maxRow[y]=Math.max(maxRow[y],rx);}
    return right;
   }
   for(let start=0;start<n;start++){
    if(!mask[start])continue;
    if(++component>=0xffffffff){rowStamp.fill(0);component=1;}
    head=tail=pixels=0;minX=w;minY=h;maxX=maxY=0;
    enqueue(start,(start/w)|0);
    while(head<tail){
     const left=queue[head],right=ends[head++],y=(left/w)|0;
     if(y>0)for(let i=left-w;i<=right-w;i++)if(mask[i])i=enqueue(i,y-1);
     if(y<h-1)for(let i=left+w;i<=right+w;i++)if(mask[i])i=enqueue(i,y+1);
    }
    const bw=maxX-minX+1,bh=maxY-minY+1,fill=pixels/(bw*bh);
    if(bw<12||bh<12||pixels<45||pixels>n*.20||Math.max(bw,bh)/Math.min(bw,bh)>3.5||fill<.17||fill>.98)continue;
    if(minX<=rect.x*w+1||minY<=rect.y*h+1||maxX>=(rect.x+rect.w)*w-2||maxY>=(rect.y+rect.h)*h-2)continue;
    const points=[];for(let y=minY;y<=maxY;y++)if(rowStamp[y]===component){points.push({x:minRow[y]-.5,y:y-.5},{x:maxRow[y]+.5,y:y+.5});}
    const shape=quadFromHull(points);if(!shape)continue;
    const tag=decode(gray,w,h,shape,rect);if(!tag)continue;
    const list=detected.get(tag.tagId)??[];
    const duplicate=list.findIndex(p=>Math.hypot(p.x-tag.x,p.y-tag.y)<.025);
    if(duplicate<0)list.push(tag);else if(list[duplicate].confidence<tag.confidence)list[duplicate]=tag;
    detected.set(tag.tagId,list);
   }
  }
  run(otsu(hist,n));
  // A second local-threshold pass helps with shadows and uneven exposure.
  if(detected.size<2)run(0,true);
  // If two copies of the same ID are in view, neither is trusted.
  return [...detected.values()].filter(a=>a.length===1).map(a=>a[0]);
 };
}
export function tagDetections(candidates){
 return Object.fromEntries(['left','right'].map(side=>{const found=candidates.filter(c=>c.side===side&&c.tagId===TAGS[side].id);return [side,found.length===1?found[0]:null];}));
}
