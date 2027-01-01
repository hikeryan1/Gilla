// Body-relative controller arm targets with a gentle thumbstick curve,
// speed-limited interpolation, and an extended, independently aimable stance.
import {stickVector} from './joy-pad-core.js?v=1';
import {constrainLiveWrist} from './joy-live-arm-core.js?v=1';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const v=(x=0,y=0,z=0)=>({x,y,z});
const mix=(a,b,t)=>v(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const DEFAULT_ARM_RESPONSE=.65;
export const createPadArm=()=>({target:null});
export function padArmTarget(side,stick,shoulder,lengths,{prepared=0,response=DEFAULT_ARM_RESPONSE,aimPrepared=true}={}){
 const sign=side==='left'?-1:1,f=clamp(prepared,0,1),s=clamp(response,.4,1.2);
 const raw=stickVector(stick,.19);
 // Keep full reach available, but make small stick movements precise.
 const curve=Math.pow(raw.magnitude,2.05-(s-.65)*.85),scale=raw.magnitude?curve/raw.magnitude:0;
 const x=raw.x*scale,y=raw.y*scale,magnitude=curve;
 const relaxed=v(sign*Math.max(.12,sign*(sign*.49+x*.99)),.76+y*(y>=0?1.30:.60),-.96-.24*magnitude+.36*Math.abs(x)+.29*Math.max(0,-y));
 // Extended hands retain independent aim, unless the player chooses
 // fixed prepared hands. Follow a longer arc, not a rigid animation.
 const a=aimPrepared?1:0;
 const extended=v(sign*Math.max(.12,sign*(sign*.46+a*x*.76)),1.14+a*y*.84,-1.28+a*(.29*Math.abs(x)+.14*Math.abs(y)));
 const p=f===1?extended:f===0?relaxed:mix(relaxed,extended,f),min=(lengths.upper+lengths.lower)*(.69+.19*f),n=distance(p,shoulder);
 if(n<min)p.z=shoulder.z-Math.sqrt(Math.max(.16,min*min-(p.x-shoulder.x)**2-(p.y-shoulder.y)**2));
 return constrainLiveWrist(shoulder,p,lengths);
}
export function stepPadArm(s,{side,stick,shoulder,lengths,dt,prepared=0,response=DEFAULT_ARM_RESPONSE,aimPrepared=true}){
 const target=padArmTarget(side,stick,shoulder,lengths,{prepared,response,aimPrepared}),sign=side==='left'?-1:1;
 const elapsed=clamp(dt??1/60,0,.06),speed=clamp(response,.4,1.2)/DEFAULT_ARM_RESPONSE;
 if(s.target){
  const a=distance(s.target,shoulder),b=distance(target,shoulder);
  const unit=(p,n)=>v((p.x-shoulder.x)/n,(p.y-shoulder.y)/n,(p.z-shoulder.z)/n);
  const gap=distance(s.target,target);
  // Limit hand travel per second, especially after a sudden full stick
  // deflection. The filter is frame-rate independent.
  const rate=(gap>.18?21:16)*speed,f=Math.min(1-Math.exp(-elapsed*rate),3.8*speed*elapsed/Math.max(.001,gap));
  const u=mix(unit(s.target,a),unit(target,b),f),m=Math.hypot(u.x,u.y,u.z),reach=a+(b-a)*f;
  s.target=m>.05?v(shoulder.x+u.x/m*reach,shoulder.y+u.y/m*reach,shoulder.z+u.z/m*reach):target;
 }else s.target=target;
 s.target=constrainLiveWrist(shoulder,s.target,lengths);
 return {target:s.target,upper:v(sign*.78,-.63,-.10),source:'joystick',tracked:true};
}
