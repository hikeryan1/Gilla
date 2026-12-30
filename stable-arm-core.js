// Anatomical arm retargeting with a continuous wrist and elbow plane.
// The same solver is used for open-air and contact-constrained hands.
const v=(x=0,y=0,z=0)=>({x,y,z});
const add=(a,b,k=1)=>v(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k);
const sub=(a,b)=>add(a,b,-1);
const mul=(a,k)=>add(v(),a,k);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a,b)=>v(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const len=a=>Math.hypot(a.x,a.y,a.z);
const unit=a=>mul(a,1/Math.max(.000001,len(a)));
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const mix=(a,b,f)=>add(a,sub(b,a),f);
const valid=p=>p&&Number.isFinite(p.x+p.y+p.z);
const project=(p,axis)=>add(p,axis,-dot(p,axis));
export const ARM_LENGTHS={upper:.385,lower:.345};
export const APE_ARM_LENGTHS={upper:.57,lower:.56};
export function createStableArm(lengths=ARM_LENGTHS){return {lengths,reach:null,pole:null,axis:null,lastPose:null};}
// The tracked elbow and wrist establish the reach. Detailed hand landmarks
// provide a small correction, not a completely different skeleton.
export function armGoal(shoulder,handTarget,poseWrist,dirs,poseWeight=1,side=1){
 const U=ARM_LENGTHS.upper,L=ARM_LENGTHS.lower,max=U+L;
 const fallback=v((handTarget.x-side*.37)*.62,(handTarget.y+.43)*.62,(handTarget.z+.82)*.73-.05);
 if(!dirs||!valid(dirs.upper)||!valid(dirs.lower))return {target:add(shoulder,fallback),upper:null};
 const a=unit(dirs.upper),b=unit(dirs.lower),chord=add(mul(a,U),b,L);
 let correction=valid(poseWrist)?sub(handTarget,poseWrist):v();
 correction=v(correction.x*.48,correction.y*.48,correction.z*.30);
 const n=len(correction);if(n>.12)correction=mul(correction,.12/n);
 let reach=add(chord,correction,clamp(poseWeight,0,1));
 // A nearly extended observation retains its anatomical reach even if
 // monocular wrist depth is slightly underestimated. No binary snapping.
 const straight=clamp((dot(a,b)-.68)/.30,0,1);
 if(len(reach)>.001&&straight>0){
  const wanted=Math.max(len(reach),len(chord)*(.92+.08*straight));
  reach=mul(unit(reach),len(reach)+(wanted-len(reach))*straight);
 }
 reach=mix(fallback,reach,clamp(poseWeight,0,1));
 if(len(reach)>max)reach=mul(unit(reach),max);
 return {target:add(shoulder,reach),upper:a};
}
// Map the hand's measured screen position relative to its measured shoulder.
// The elbow observation determines reach, not where the wrist is on screen.
export function trackedArmGoal(shoulder,hand,poseShoulder,dirs,weight=1,side=1,lengths=ARM_LENGTHS){
 const U=lengths.upper,L=lengths.lower,max=U+L-.001;
 const base=valid(poseShoulder)?poseShoulder:v(side*.37,-.43,0);
 const scale=(U+L)/(ARM_LENGTHS.upper+ARM_LENGTHS.lower);
 const screen=v((hand.x-base.x)*.54*scale,(hand.y-base.y)*.54*scale,0);
 const depth=clamp((hand.z+.82)*.76*scale,-max,.25);
 let delta=v(screen.x,screen.y,depth-.09),upper=null;
 if(dirs&&valid(dirs.upper)&&valid(dirs.lower)){
  upper=unit(dirs.upper);const lower=unit(dirs.lower),chord=add(mul(upper,U),lower,L);
  const extent=clamp(len(chord),.09,max),planar=Math.hypot(screen.x,screen.y);
  const f=clamp(weight,0,1);
  // When projected joints agree, preserve the real hand position. When
  // foreshortened, the metric chord provides the missing depth.
  const projected=Math.hypot(chord.x,chord.y);
  // A clearly sideward/vertical arm should stay in the camera plane rather
  // than gaining invented depth just because body scale is estimated.
  const planarReach=Math.abs(chord.z)<.15?projected:clamp(planar*.65+projected*.35,0,extent);
  const xy=planar>.015?mul(screen,planarReach/planar):v(chord.x,chord.y,0);
  const dirZ=Math.abs(chord.z)>.08?Math.sign(chord.z):Math.sign(depth-.09);
  const z=dirZ*Math.sqrt(Math.max(0,extent*extent-xy.x*xy.x-xy.y*xy.y));
  const direct=v(xy.x,xy.y,z);
  const observed=mix(chord,direct,.78);
  const target=mul(unit(observed),extent);
  delta=mix(delta,target,f);
  if(f>.8)delta=mul(unit(delta),extent);
 }
 if(len(delta)>max)delta=mul(unit(delta),max);
 return {target:add(shoulder,delta),upper};
}
export function smoothArmWrist(s,shoulder,target,dt,immediate=false){
 const max=s.lengths.upper+s.lengths.lower-.001;
 let goal=sub(target,shoulder),d=len(goal);
 if(d<.045)goal=v(0,-.12,-.025);else if(d>max)goal=mul(goal,max/d);
 if(!s.reach||immediate)s.reach=goal;
 else{
  const diff=sub(goal,s.reach),gap=len(diff);
  const f=gap<.002?0:1-Math.exp(-clamp(dt,0,.075)*clamp(23+gap*80,23,48));
  const step=Math.min(gap*f,Math.max(.004,dt*7.2));
  if(gap>.000001){
   const t=step/gap,oldLength=len(s.reach),newLength=len(goal);
   const direction=mix(unit(s.reach),unit(goal),t);
   // Interpolating Cartesian points cuts across the arc and bends straight arms.
   // Interpolate direction and radius separately instead.
   s.reach=len(direction)>.001?mul(unit(direction),oldLength+(newLength-oldLength)*t):add(s.reach,diff,t);
  }
 }
 return add(shoulder,s.reach);
}
// Preserve a projected previous bend direction when the measured arm is
// nearly straight or views are ambiguous. A new pole rotates smoothly
// around the wrist axis, even when the observed direction is opposite.
export function solveStableArm(s,shoulder,actualWrist,upperHint,dt,side=1,poleRate=9){
 const U=s.lengths.upper,L=s.lengths.lower;
 let chord=sub(actualWrist,shoulder);if(len(chord)<.001)chord=v(0,-1,0);
 const axis=unit(chord),d=clamp(len(sub(actualWrist,shoulder)),Math.abs(U-L)+.009,U+L-.001);
 const along=(U*U-L*L+d*d)/(2*d),height=Math.sqrt(Math.max(0,U*U-along*along));
 let prior=s.pole?project(s.pole,axis):v();
 if(len(prior)<.025)prior=project(v(side*.58,-.70,.22),axis);
 if(len(prior)<.025)prior=project(v(side,0,0),axis);
 if(len(prior)<.025)prior=project(v(0,0,1),axis);
 prior=unit(prior);
 let wanted=valid(upperHint)?project(upperHint,axis):v();
 if(len(wanted)>.055&&height>.035){
  wanted=unit(wanted);
  const angle=Math.atan2(dot(axis,cross(prior,wanted)),clamp(dot(prior,wanted),-1,1));
  const limited=clamp(angle,-dt*poleRate,dt*poleRate);
  prior=unit(add(mul(prior,Math.cos(limited)),cross(axis,prior),Math.sin(limited)));
 }
 s.pole=prior;s.axis=axis;
 const wrist=add(shoulder,axis,d),elbow=add(add(shoulder,axis,along),prior,height);
 return {shoulder,elbow,wrist};
}

// Continuous straightness inference avoids toggling the rig abruptly when
// a noisy landmark crosses an angle threshold. Screen evidence can reduce
// depth artifacts, but cannot override a clearly folded 3D elbow.
export function continuousDirections(source,image){
 if(!source?.every(valid)||source.length!==3)return null;
 const d1=sub(source[1],source[0]),d2=sub(source[2],source[1]);
 if(len(d1)<.01||len(d2)<.01)return null;
 let a=unit(d1),b=unit(d2);const chord=unit(add(d1,d2)),agreement=dot(a,b);
 let flatten=clamp((agreement-.88)/.115,0,1);
 if(image?.length===3&&image.every(valid)){
  const i1=sub(image[1],image[0]),i2=sub(image[2],image[1]);i1.z=i2.z=0;
  if(Math.min(len(i1),len(i2))>.012){
   const same=dot(unit(i1),unit(i2)),ratio=len(i1)/len(i2);
   if(ratio>.48&&ratio<2.1)flatten=Math.max(flatten,clamp((same-.94)/.055,0,1)*clamp((agreement-.25)/.48,0,1));
  }
 }
 if(chord.z<-.65&&agreement>.6)flatten=Math.max(flatten,clamp((agreement-.60)/.34,0,1));
 a=unit(mix(a,chord,flatten));b=unit(mix(b,chord,flatten));return {upper:a,lower:b};
}
