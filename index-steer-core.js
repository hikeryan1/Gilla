// An extended index with folded fingers is a relative swipe, not a rate joystick.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const dead=(v,d)=>Math.sign(v)*Math.max(0,Math.abs(v)-d);
function classify(points,aspect,metric,latched){
 if(points?.length!==21||!points.every(p=>Number.isFinite(p.x+p.y+(p.z??0))))return null;
 const d=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y,metric?(a.z-b.z):0);
 const palm=d(points[0],points[9]);if(palm<(metric?.015:.003)||palm>(metric?.25:1))return null;
 const fingers=[[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]].map(ids=>{
  const [a,b,c,e]=ids.map(i=>points[i]),path=d(a,b)+d(b,c)+d(c,e);
  return {ratio:d(a,e)/Math.max(.00001,path),reach:d(a,e)/palm,tip:d(e,points[0])/palm,mid:d(b,points[0])/palm};
 });
 const [index,...rest]=fingers;
 return index.ratio>(latched?.78:.86)&&index.reach>(latched?.56:.67)&&rest.filter(f=>f.ratio<(latched?.84:.77)||f.reach<.56||f.tip<f.mid*.96).length===3;
}
export function indexPose(image,world,aspect=4/3,latched=false){
 // When a distant hand is foreshortened, either observation may carry the
 // clearer finger silhouette. Temporal confirmation below rejects one-frame noise.
 return classify(world,1,true,latched)===true||classify(image,aspect,false,latched)===true;
}
export function createIndexSteer(){return {owner:null,candidate:null,start:null,anchor:null,scale:.4,lastStamp:-Infinity,received:-Infinity,yaw:0,pitch:0,dx:0,dy:0,missingAt:-Infinity,releaseAt:-Infinity};}
export function resetIndexSteer(s){Object.assign(s,createIndexSteer());}
const usable=p=>p?.pointing&&!p.held&&Number.isFinite(p.x+p.y);
export function updateIndexSteer(s,pair,stamp,now=stamp,gain=1){
 if(!Number.isFinite(stamp)||stamp<=s.lastStamp)return false;
 if(now-stamp>300){resetIndexSteer(s);return false;}
 const ids=[0,1].filter(i=>usable(pair?.[i]));
 if(s.owner!==null){
  const p=pair?.[s.owner];
  if(p?.held||now-s.received>330){resetIndexSteer(s);s.lastStamp=stamp;return false;}
  if(!usable(p)){
   // Preserve the owner through a brief missed/folded-finger frame. Do not
   // apply motion from a missing landmark or rebase to the other hand.
   if(!Number.isFinite(s.missingAt))s.missingAt=now;
   s.lastStamp=stamp;s.yaw=s.pitch=s.dx=s.dy=0;
   if(now-s.missingAt>115){resetIndexSteer(s);s.lastStamp=stamp;}
   return false;
  }
  const scale=clamp(p.scale||s.scale,.055,.90);
  if(Number.isFinite(s.missingAt)){
   s.anchor={x:p.x,y:p.y};s.missingAt=-Infinity;
   s.lastStamp=stamp;s.received=now;return true;
  }
  // Relative swipe: tolerate quick movement without allowing stationary
  // fingers to spin. A second hand does not steal an established clutch.
  const dx=(p.x-s.anchor.x)/scale,dy=(p.y-s.anchor.y)/scale;
  if(Math.abs(dx)>1.8||Math.abs(dy)>1.8){s.anchor={x:p.x,y:p.y};s.lastStamp=stamp;s.received=now;return true;}
  const gx=clamp(gain,.25,2.2)*7.1;
  const x=dead(dx,.009),y=dead(dy,.014);
  if(x){s.yaw=clamp(s.yaw+clamp(x*gx,-1.8,1.8),-2.7,2.7);s.anchor.x=p.x-Math.sign(dx)*scale*.004;}
  if(y){s.pitch=clamp(s.pitch-clamp(y*gx*.45,-.65,.65),-.90,.90);s.anchor.y=p.y-Math.sign(dy)*scale*.006;}
  s.dx=clamp(x,-.45,.45);s.dy=clamp(y,-.55,.55);s.lastStamp=stamp;s.received=now;return true;
 }
 s.lastStamp=stamp;s.received=now;
 if(ids.length!==1){s.candidate=null;s.start=null;return false;}
 const i=ids[0],p=pair[i];
 if(s.candidate!==i||!s.start||stamp-s.start.t>320){s.candidate=i;s.start={t:stamp,x:p.x,y:p.y};return false;}
 if(stamp-s.start.t<12)return false;
 s.owner=i;s.anchor={x:s.start.x,y:s.start.y};s.scale=clamp(p.scale||.4,.055,.90);s.candidate=null;s.start=null;
 // Count the first intentional swipe too.
 s.lastStamp=-Infinity;return updateIndexSteer(s,pair,stamp,now,gain);
}
export function consumeIndexSteer(s,now,dt){
 if(s.owner===null)return {yaw:0,pitch:0};
 if(now-s.received>300){resetIndexSteer(s);return {yaw:0,pitch:0};}
 const f=1-Math.exp(-clamp(dt,0,.05)*48),yaw=s.yaw*f,pitch=s.pitch*f;
 s.yaw-=yaw;s.pitch-=pitch;s.dx*=1-f;s.dy*=1-f;
 if(Math.abs(s.yaw)<.00015)s.yaw=0;if(Math.abs(s.pitch)<.00015)s.pitch=0;
 return {yaw,pitch};
}
