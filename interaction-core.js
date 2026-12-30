// Treat strongly overlapping detections as uncertain, not as new hand poses.
export function handsOverlap(slots,aspect=4/3,anchors=null){
 const d=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
 const pair=slots?.filter(l=>l?.length===21)||[];
 if(pair.length===2){
  const [a,b]=pair,scale=Math.max(.008,(d(a[0],a[9])+d(b[0],b[9]))/2);
  const palm=[0,5,9,13,17].reduce((sum,i)=>sum+d(a[i],b[i]),0)/5;
  if(palm<scale*.55||d(a[0],b[0])<scale*.7&&d(a[9],b[9])<scale*.8)return true;
 }
 if(anchors?.every(Boolean)&&pair.length<2&&d(anchors[0],anchors[1])<.055)return true;
 return false;
}
export function recordMotion(samples,point,stamp){
 if(!Number.isFinite(stamp)||stamp<= (samples.at(-1)?.stamp??-Infinity))return;
 samples.push({x:point.x,y:point.y,z:point.z,stamp});
 while(samples.length>1&&stamp-samples[0].stamp>180)samples.shift();
}
export function throwVelocity(samples,now){
 const last=samples.at(-1),first=samples[0];
 if(!last||!first||now-last.stamp>260||last.stamp-first.stamp<25)return {x:0,y:0,z:0};
 const dt=(last.stamp-first.stamp)/1000;
 const v={x:(last.x-first.x)/dt,y:(last.y-first.y)/dt,z:(last.z-first.z)/dt};
 const speed=Math.hypot(v.x,v.y,v.z);
 const gain=speed<.18?0:Math.min(1.65,7/speed);
 return {x:v.x*gain,y:v.y*gain,z:v.z*gain};
}
// Metric finger joint angles disambiguate an open hand pointing at the lens
// from a camera-plane silhouette that looks like a fist.
export function metricGrip(world,was=false){
 if(world?.length!==21||!world.every(p=>Number.isFinite(p.x+p.y+p.z)))return null;
 const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 const palm=d(world[0],world[9]);if(palm<.015||palm>.25)return null;
 let folded=0;
 for(const [base,mid,tip] of [[5,6,8],[9,10,12],[13,14,16],[17,18,20]]){
  const a=world[base],b=world[mid],c=world[tip];
  const l=d(a,b),r=d(b,c);if(l<.003||r<.003)return null;
  const cosine=((b.x-a.x)*(c.x-b.x)+(b.y-a.y)*(c.y-b.y)+(b.z-a.z)*(c.z-b.z))/(l*r);
  if(cosine<(was?.50:.20)||d(a,c)<palm*(was?.65:.48))folded++;
 }
 return folded>=3;
}

// Store raw tracked wrist samples, not rendered arms or avatar locomotion.
// The final opening frame may be still; select a recent coherent reach.
export function recordThrowMotion(samples,point,stamp){
 if(!Number.isFinite(stamp)||!Number.isFinite(point.x+point.y+point.z)||stamp<=(samples.at(-1)?.stamp??-Infinity))return;
 samples.push({...point,stamp});
 while(samples.length>1&&stamp-samples[0].stamp>275)samples.shift();
}
export function measuredThrowVelocity(samples,now){
 const last=samples.at(-1),zero={x:0,y:0,z:0};
 if(!last||now-last.stamp>230)return zero;
 let best=null;
 for(let j=samples.length-1;j>0;j--){
  const b=samples[j];if(last.stamp-b.stamp>145)break;
  for(let i=j-1;i>=0;i--){
   const a=samples[i],ms=b.stamp-a.stamp;if(ms>180)break;if(ms<45)continue;
   const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,speed=Math.hypot(x,y,z)/(ms/1000);
   if(Math.hypot(x,y,z)<.065||speed<.38)continue;
   const score=speed*(1-(last.stamp-b.stamp)/300)*(z<-.05?1.15:1);
   if(!best||score>best.score)best={x:x/(ms/1000),y:y/(ms/1000),z:z/(ms/1000),speed,score};
  }
 }
 if(!best)return zero;
 const gain=Math.min(2.25,9/best.speed);
 return {x:best.x*gain,y:best.y*gain,z:best.z*gain};
}
