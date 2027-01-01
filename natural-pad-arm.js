import {solveStableArm} from './stable-arm-core.js';
import {keepElbowOutside} from './joy-arm-visual-core.js?v=3';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),v=(x=0,y=0,z=0)=>({x,y,z});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const mix=(a,b,t)=>v(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);
export const createNaturalPadArm=()=>({last:null,released:null,remaining:0,anchored:false});
// A continuous outward/downward bend plane, easing toward a low elbow on
// a side reach and toward a back/outward elbow on overhead reaches.
export function naturalElbowHint(side,shoulder,wrist,contact=false){
 const sign=side==='left'?-1:1,dx=sign*(wrist.x-shoulder.x),dy=wrist.y-shoulder.y;
 const high=clamp(dy/.85,0,1),low=clamp(-dy/.9,0,1),out=clamp(dx/.95,0,1);
 return v(sign*(.58-.18*out+.19*high),-.62-.22*out+.25*low+.16*high,.16+.38*low+.20*high+(contact?.10:0));
}
export function solveNaturalPadArm(state,ik,{side,shoulder,target,anchor=false,dt=1/60}){
 const d=clamp(dt,0,.065);
 // A contact wrist stays precisely fixed in world space. On release, ease
 // back toward the live stick pose across a short arc rather than snapping.
 if(anchor){state.remaining=0;state.released=null;}
 else if(state.anchored&&state.last){state.released={...state.last};state.remaining=.14;}
 state.anchored=!!anchor;let end=target;
 if(!anchor&&state.remaining>0&&state.released){
  state.remaining=Math.max(0,state.remaining-d);
  const t=1-state.remaining/.14,f=t*t*(3-2*t);
  end=mix(state.released,target,f);
 }
 const max=ik.lengths.upper+ik.lengths.lower-.001,n=dist(shoulder,end);
 if(n>max)end=mix(shoulder,end,max/n);
 const sign=side==='left'?-1:1;
 const solved=keepElbowOutside(solveStableArm(ik,shoulder,end,naturalElbowHint(side,shoulder,end,anchor),d||1/60,sign,16),side,ik.lengths.upper,ik.lengths.lower);
 state.last={...solved.wrist};return solved;
}
