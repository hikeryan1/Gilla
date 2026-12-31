// Visual-only continuous hand pose. A guessed/held pose is never a physics input.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const vec=(x=0,y=0,z=0)=>({x,y,z});
const norm=v=>Math.hypot(v.x,v.y,v.z);
const sub=(a,b)=>vec(a.x-b.x,a.y-b.y,a.z-b.z);
const add=(a,b,k=1)=>vec(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k);
const unit=v=>{const n=Math.max(.00001,norm(v));return vec(v.x/n,v.y/n,v.z/n);};
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
export const createVisualMemory=()=>({last:null,velocity:vec(),hold:null,missing:false,mode:'rest'});
export function updateVisualMemory(m,current,measured,partial,rest,at,dt,cameraOn=true){
 const fresh=p=>p&&Number.isFinite(p.t)&&at>=p.t&&at-p.t<=205;
 let target=current,rate=42,cap=8;
 if(fresh(measured)){
  const previous=m.last,age=previous?measured.t-previous.t:Infinity;
  if(!previous||age>0){
   if(previous&&age<=190&&!m.missing){
    const d=sub(measured,previous),speed=norm(d)/Math.max(.012,age/1000),factor=Math.min(1,2.2/Math.max(.001,speed));
    m.velocity=vec(d.x*1000/age*factor,d.y*1000/age*factor,d.z*1000/age*factor);
   }else m.velocity=vec();
   m.last={...measured};
  }
  if(m.missing){rate=19;cap=3.6;}else {const gap=norm(sub(measured,current));rate=measured.tag?(gap>.045?105:47):(gap>.045?68:32);cap=measured.tag?22:14;}m.missing=false;m.hold=null;m.mode='measured';target=measured;
 }else if(fresh(partial)&&m.last&&norm(sub(partial,m.last))<.52){
  // At the edge, only direction is usable; keep the last reliable reach.
  if(!m.missing)m.hold={...current};
  m.missing=true;m.mode='edge';target={...partial,z:m.last.z};rate=18;cap=2.4;
 }else if(cameraOn&&m.last){
  if(!m.missing||!m.hold||m.mode==='edge')m.hold={...current};
  m.missing=true;
  const horizon=clamp((at-m.last.t-36)/1000,0,.10);
  const prediction=add(m.hold,m.velocity,horizon),d=sub(prediction,m.hold),mag=norm(d);
  target={...add(m.hold,d,Math.min(1,.095/Math.max(.00001,mag))),t:m.hold.t};
  m.mode=horizon<.10?'estimated':'held';rate=16;cap=1.6;
 }else{
  m.missing=false;m.hold=null;m.mode='rest';target=rest;rate=4;cap=1.3;
 }
 const d=sub(target,current),distance=norm(d),step=Math.min(1-Math.exp(-Math.max(0,dt)*rate),cap*Math.max(0,dt)/Math.max(.00001,distance));
 if(distance<.000001)return current;
 return {...add(current,d,step),t:target.t};
}
export function createHandAlignment(){return {flip:false,locked:false,votes:0};}
export function updateHandAlignment(s,left,right,facing){
 if(s.locked||!left?.visible||!right?.visible||left.partial||right.partial)return false;
 const difference=(right.x-left.x)*(facing==='user'?-1:1);
 if(Math.abs(difference)<.13){s.votes=0;return false;}
 const wanted=difference<0?-1:1;
 s.votes=Math.sign(s.votes)===wanted?s.votes+wanted:wanted;
 if(Math.abs(s.votes)>=3){const flip=s.votes<0,changed=flip!==s.flip;s.flip=flip;s.locked=true;return changed;}
 return false;
}
export function handScreenX(x,facing,flip=false){const projected=facing==='user'?1-x:x;return flip?1-projected:projected;}
export function sideX(x,side,min=.14){const sign=side==='left'?-1:1;return sign*Math.max(min,sign*x);}
export function constrainFreeWrist(shoulder,target,side,length,extension=0,estimated=false){
 const sign=side==='left'?-1:1;
 const p=vec(sideX(clamp(target.x,-1.56,1.56),side),clamp(target.y,.08,2.47),Math.min(-.18,target.z));
 const delta=sub(p,shoulder),d=norm(delta);
 // Controller-only tracking has no elbow landmarks. Use a mostly extended
 // neutral reach, modest bend near the chest, or nearly full trigger reach.
 const fraction=estimated ? .89 : p.z< -1.05 ? .978 : p.z>-.50 ? .90 : .95;
 const free=clamp(Math.max(d,length*fraction),.10,length-.004);
 const reach=free+(length-.003-free)*clamp(extension,0,1);
 let direction=unit(delta),wrist=add(shoulder,direction,reach);
 if(sign*wrist.x<.14){
  wrist.x=sign*.14;const dx=wrist.x-shoulder.x,rem=Math.sqrt(Math.max(0,reach*reach-dx*dx)),yz=Math.hypot(delta.y,delta.z);
  wrist.y=shoulder.y+delta.y/Math.max(.00001,yz)*rem;wrist.z=shoulder.z+delta.z/Math.max(.00001,yz)*rem;
 }
 if(wrist.y<.08||wrist.y>2.47){
  wrist.y=clamp(wrist.y,.08,2.47);
  const dx=wrist.x-shoulder.x,dy=wrist.y-shoulder.y,remaining=reach*reach-dx*dx-dy*dy;
  if(remaining>=0)wrist.z=shoulder.z-Math.sqrt(remaining);
 }
 return wrist;
}
// Use an outward bend plane, and if the previous pole projects inward
// correct it geometrically without changing bone lengths or wrist position.
export function keepElbowOutside(solved,side,upper,lower){
 const {shoulder,elbow,wrist}=solved,sign=side==='left'?-1:1;
 if(sign*elbow.x>=.105)return solved;
 const chord=sub(wrist,shoulder),d=norm(chord);if(d<.001)return solved;
 const axis=unit(chord),along=(upper*upper-lower*lower+d*d)/(2*d),height=Math.sqrt(Math.max(0,upper*upper-along*along));
 const lateral=vec(sign,0,0);
 let pole=sub(lateral,vec(axis.x*dot(lateral,axis),axis.y*dot(lateral,axis),axis.z*dot(lateral,axis)));
 if(norm(pole)<.001){const down=vec(0,-1,0),q=dot(down,axis);pole=sub(down,vec(axis.x*q,axis.y*q,axis.z*q));}
 return {...solved,elbow:add(add(shoulder,axis,along),unit(pole),height)};
}

// Measured controller wrist retargeting. Camera coordinates define a body-
// relative target, not a ray attached to the game camera. This preserves
// intentional crossing and flexion without stretching the two-bone chain.
export function bodyTrackedWrist(hand,eye=1.42){
 return vec(hand.x*1.48,1.19+(hand.y-eye)*1.60,hand.z*.96+.08);
}
export function constrainTrackedWrist(shoulder,target,length){
 const p=vec(clamp(target.x,-1.85,1.85),clamp(target.y,.075,2.52),clamp(target.z,-1.65,.12));
 const d=sub(p,shoulder),n=norm(d);
 if(n<.08)return add(shoulder,vec(0,-.08,-.04));
 return n>length-.003?add(shoulder,d,(length-.003)/n):p;
}
// A tracked free hand must not be frozen by a latched preparation button.
// Actual movement/plant and climbing take priority, then return to tracking.
export function trackedActionPose(pose,phase,tracked,climbing,recovery=0){
 if(!pose||!tracked||climbing)return pose;
 if(phase==='idle')return null;
 if(phase==='recover')return {...pose,weight:pose.weight*(1-clamp(recovery,0,1))};
 return pose;
}
