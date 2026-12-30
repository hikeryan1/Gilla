// Bounded extrapolation: a consistent moving wrist may lead its last sample;
// abrupt stops, reversals, missing data and hand overlap do not invent motion.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const v=(x=0,y=0,z=0)=>({x,y,z});
const mag=p=>Math.hypot(p.x,p.y,p.z);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
export function createMotionPredictor(){return {point:null,stamp:-Infinity,velocity:v(),quality:0,rate:0,delta:0};}
export function updateMotionPredictor(s,point,stamp){
 if(!Number.isFinite(point.x+point.y+point.z+stamp)||stamp<=s.stamp)return false;
 const seconds=(stamp-s.stamp)/1000;
 if(!s.point||seconds>.24){s.point={...point};s.stamp=stamp;s.velocity=v();s.quality=0;return true;}
 const dt=clamp(seconds,.012,.2),raw=v((point.x-s.point.x)/dt,(point.y-s.point.y)/dt,(point.z-s.point.z)/dt),speed=mag(raw),prior=mag(s.velocity);
 if(speed<.16){s.velocity=v();s.quality=0;}
 else{
  const aligned=prior>.15?dot(raw,s.velocity)/(prior*speed):0;
  const scale=Math.min(1,6/Math.max(.01,speed)),f=aligned<.25?1:.72;
  s.velocity=v(...['x','y','z'].map(a=>s.velocity[a]*(1-f)+raw[a]*scale*f));
  s.quality=aligned>.72?Math.min(1,s.quality+.38):.15;
 }
 s.point={...point};s.stamp=stamp;s.delta=seconds;s.rate=1/dt;return true;
}
export function predictMotion(s,base,now,maxOffset=.09){
 const age=now-s.stamp;if(!s.point||age<0||age>135||s.quality<.3)return {...base};
 const time=Math.min(.07,age/1000)*s.quality;
 const distance=mag(s.velocity)*time,scale=distance>maxOffset?maxOffset/distance:1;
 return v(base.x+s.velocity.x*time*scale,base.y+s.velocity.y*time*scale,base.z+s.velocity.z*time*scale);
}
// Keep the palm reference tied to camera scale during stable reframing;
// deliberately reaching toward the lens is not treated as calibration.
export function updatePalmCalibration(s,size,span,stamp,free=true){
 if(!Number.isFinite(size)||size<=.002)return s.reference??size;
 if(!s.reference||stamp-(s.stamp??stamp)>700){s.reference=size;s.span=span;s.stamp=stamp;return size;}
 const oldSpan=s.span;s.stamp=stamp;
 if(!Number.isFinite(span)||span<.055||!Number.isFinite(oldSpan)||oldSpan<.055){s.span=span;return s.reference;}
 const ratio=span/oldSpan,palm=size/s.reference;
 if(free&&ratio>.65&&ratio<1.5&&Math.abs(ratio-1)>.006&&Math.abs(Math.log(palm/ratio))<.10)s.reference*=ratio;
 s.span=span;return s.reference;
}
