// Original joystick arm poses: the stick aims the hand in a comfortable
// body-relative arc. Automatic depth keeps hands forward and on their
// own sides; exact two-bone arm solving is shared with the main game.
import {stickVector} from './joy-pad-core.js?v=1';
import {constrainLiveWrist} from './joy-live-arm-core.js?v=1';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const v=(x=0,y=0,z=0)=>({x,y,z});
const mix=(a,b,t)=>v(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const createPadArm=()=>({target:null});
export function padArmTarget(side,stick,shoulder,lengths){
 const sign=side==='left'?-1:1,{x,y,magnitude}=stickVector(stick);
 // Neutral palms are relaxed in front of the body. Up/down changes height,
 // side deflection reaches laterally, and automatic depth makes either
 // extreme use a broad natural reach rather than folding toward the chest.
 const p=v(sign*Math.max(.12,sign*(sign*.49+x*.99)),.76+y*(y>=0?1.30:.60),-.96-.24*magnitude+.36*Math.abs(x)+.29*Math.max(0,-y));
 // Never let an inward stick create a severely collapsed arm.
 const n=distance(p,shoulder),min=(lengths.upper+lengths.lower)*.69;
 if(n<min)p.z=shoulder.z-Math.sqrt(Math.max(.16,min*min-(p.x-shoulder.x)**2-(p.y-shoulder.y)**2));
 return constrainLiveWrist(shoulder,p,lengths);
}
export function stepPadArm(s,{side,stick,shoulder,lengths,dt}){
 const target=padArmTarget(side,stick,shoulder,lengths),sign=side==='left'?-1:1;
 const gap=s.target?distance(target,s.target):Infinity;
 const rate=gap>.18?63:38,f=1-Math.exp(-clamp(dt||1/60,0,.06)*rate);
 if(s.target){
  // Blend direction and reach separately rather than cutting through the
  // shoulder as the stick sweeps from down to up.
  const a=distance(s.target,shoulder),b=distance(target,shoulder);
  const unit=(p,n)=>v((p.x-shoulder.x)/n,(p.y-shoulder.y)/n,(p.z-shoulder.z)/n);
  const u=mix(unit(s.target,a),unit(target,b),f),m=Math.hypot(u.x,u.y,u.z);
  const reach=a+(b-a)*f;
  s.target=m>.05?v(shoulder.x+u.x/m*reach,shoulder.y+u.y/m*reach,shoulder.z+u.z/m*reach):target;
 }else s.target=target;
 s.target=constrainLiveWrist(shoulder,s.target,lengths);
 // The elbow points outward and slightly down. A high hand has an
 // upward-oriented upper arm naturally through the two-bone geometry.
 const hint=v(sign*.78,-.63,-.10);
 return {target:s.target,upper:hint,source:'joystick',tracked:true};
}
