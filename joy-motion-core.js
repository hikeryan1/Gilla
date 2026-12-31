// Color-marker tracking: deterministic and local; no video upload or inferred hidden hand positions.
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function hsv(r,g,b){
 const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;let h=0;
 if(d){if(max===r)h=(g-b)/d;else if(max===g)h=(b-r)/d+2;else h=(r-g)/d+4;h=(h+6)%6/6;}
 return {h,s:max?d/max:0,v:max/255};
}
export const hueDistance=(a,b)=>Math.min(Math.abs(a-b),1-Math.abs(a-b));
export function sampleMarker(rgba,w,h,x,y){
 x=clamp(Math.round(x),0,w-1);y=clamp(Math.round(y),0,h-1);
 const c=[];for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
  const i=(clamp(y+dy,0,h-1)*w+clamp(x+dx,0,w-1))*4;const v=hsv(rgba[i],rgba[i+1],rgba[i+2]);if(v.s>=.35&&v.v>=.17)c.push({...v,r:rgba[i],g:rgba[i+1],b:rgba[i+2]});
 }
 if(c.length<13)return null;
 const center=c.reduce((best,v)=>{const cost=c.reduce((sum,u)=>sum+hueDistance(v.h,u.h),0);return !best||cost<best.cost?{v,cost}:best;},null).v;
 const near=c.filter(v=>hueDistance(v.h,center.h)<.045);if(near.length<13)return null;
 return {...center,x:(x+.5)/w,y:(y+.5)/h};
}
export function compatible(a,b){return !a||!b||hueDistance(a.h,b.h)>=.12;}
export function makeTracker(w,h){
 const n=w*h,labels=new Uint8Array(n),queue=new Int32Array(n);
 return function detect(rgba,markers,prior={}){
  labels.fill(0);const active=['left','right'].filter(k=>markers[k]);const result={left:null,right:null};
  if(!active.length)return result;
  for(let p=0;p<n;p++){
   const j=p*4,r=rgba[j],g=rgba[j+1],b=rgba[j+2],max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
   if(max<42||d<25||d/max<.31)continue;
   const v=hsv(r,g,b);let best=.068,label=0;
   for(let a=0;a<active.length;a++){const m=markers[active[a]],err=hueDistance(v.h,m.h);
    if(v.s<Math.max(.31,m.s*.48)||v.v<Math.max(.16,m.v*.32)||err>=best)continue;
    best=err;label=a+1;
   }
   labels[p]=label;
  }
  const groups=active.map(()=>[]);
  for(let p=0;p<n;p++){
   const label=labels[p];if(!label)continue;
   labels[p]=0;queue[0]=p;let head=0,tail=1,sx=0,sy=0,minX=w,maxX=0,minY=h,maxY=0;
   while(head<tail){
    const i=queue[head++],x=i%w,y=(i/w)|0;sx+=x;sy+=y;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    if(x>0&&labels[i-1]===label){labels[i-1]=0;queue[tail++]=i-1;}
    if(x<w-1&&labels[i+1]===label){labels[i+1]=0;queue[tail++]=i+1;}
    if(y>0&&labels[i-w]===label){labels[i-w]=0;queue[tail++]=i-w;}
    if(y<h-1&&labels[i+w]===label){labels[i+w]=0;queue[tail++]=i+w;}
   }
   if(tail<Math.max(12,n*.00016)||tail>n*.22)continue;
   const bw=maxX-minX+1,bh=maxY-minY+1,fill=tail/(bw*bh);
   if(fill<.2||bw<3||bh<3)continue;
   groups[label-1].push({x:(sx/tail+.5)/w,y:(sy/tail+.5)/h,area:tail/n,box:{x:minX/w,y:minY/h,w:bw/w,h:bh/h},confidence:clamp(fill*.55+Math.min(1,tail/100)*.45,0,1)});
  }
  active.forEach((side,a)=>{
   const m=markers[side],old=prior[side]??m,g=groups[a];
   // Prefer the previous neighborhood and moderate area continuity over large background regions.
   let best=null,score=-Infinity;
   for(const c of g){
    const dist=Math.hypot(c.x-old.x,c.y-old.y),areaRatio=old.area?Math.abs(Math.log(c.area/old.area)):0;
    if(prior[side]&&dist>.43)continue;
    const s=c.confidence*1.1-dist*3-Math.min(areaRatio,3)*.32+Math.min(c.area*100,.35);
    if(s>score){score=s;best=c;}
   }
   result[side]=best;
  });
  return result;
 };
}
export function updateTrack(old,measurement,t){
 if(!measurement)return old?{...old,visible:false,vx:0,vy:0,speed:0,missed:true}:null;
 if(!old||!old.visible||old.partial||measurement.partial||t-old.t>220)return {...measurement,t,visible:true,vx:0,vy:0,speed:0};
 const dt=clamp((t-old.t)/1000,.008,.15),dist=Math.hypot(measurement.x-old.x,measurement.y-old.y);
 // Fast response to large deliberate changes, low jitter for nearly still controllers.
 const tag=Number.isInteger(measurement.tagId);
 const alpha=tag?clamp(1-Math.exp(-dt*(dist>.012?90:40)),.35,.98):clamp(1-Math.exp(-dt*(dist>.025?35:14)),.14,.92);
 const x=old.x+(measurement.x-old.x)*alpha,y=old.y+(measurement.y-old.y)*alpha;
 const vx=(x-old.x)/dt,vy=(y-old.y)/dt;
 return {...measurement,x,y,t,visible:true,vx,vy,speed:Math.hypot(vx,vy)};
}
export function relativeDepth(area,baseline){return baseline>0&&area>0?clamp(Math.sqrt(baseline/area),.55,1.8):1;}
export function mappedTriggers(devices,assignments){
 const result={left:false,right:false,available:{left:false,right:false}};
 for(const side of ['left','right']){
  const a=assignments[side];if(!a)continue;const dev=devices.find(d=>d.key===a.key);
  if(!dev||!dev.buttons[a.button])continue;
  result.available[side]=true;const b=dev.buttons[a.button];result[side]=b.pressed||b.value>=.65;
 }
 return result;
}
// Request the back-facing camera specifically, but allow a desktop's only webcam
// when starting in front-camera mode.
export function cameraConstraints(facing){
 return {audio:false,video:{facingMode:facing==='environment'?{exact:'environment'}:{ideal:'user'},width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:60}}};
}
export const oppositeFacing=facing=>facing==='environment'?'user':'environment';
export const projectedX=(x,facing)=>facing==='environment'?x:1-x;
