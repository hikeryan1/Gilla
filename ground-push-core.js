// Virtual ground contact: never stretch the body's arm to reach the floor.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function floorWristTarget(shoulder,desired,floorY,maxReach=.722){
 const y=floorY+.035,dy=y-shoulder.y;
 if(Math.abs(dy)>=maxReach)return null;
 const radius=Math.sqrt(maxReach*maxReach-dy*dy);
 const dx=desired.x-shoulder.x,dz=desired.z-shoulder.z,d=Math.hypot(dx,dz);
 const f=d>radius?radius/Math.max(.001,d):1;
 return {x:shoulder.x+dx*f,y,z:shoulder.z+dz*f};
}
// A planted wrist stays at one world position until release or reach limit.
export function updateFloorAnchor(old,shoulder,desired,floorY,plant,maxReach=.722){
 const next=floorWristTarget(shoulder,desired,floorY,maxReach);
 if(!plant||!next)return {anchor:null,target:next};
 if(old&&Math.abs(old.y-(floorY+.035))<.035&&Math.hypot(old.x-shoulder.x,old.y-shoulder.y,old.z-shoulder.z)<maxReach+.006)return {anchor:old,target:old};
 return {anchor:next,target:next};
}
export function floorStanceWeight(previous,wanted,dt){
 return clamp(previous+(Number(wanted)-previous)*(1-Math.exp(-clamp(dt,0,.075)*(wanted?21:9))),0,1);
}

// A stroke owns exactly one ground anchor. Exceeding anatomical reach
// releases it until the next independently detected stroke.
export function updateStrokePlant(s,id,shoulder,desired,floorY,active,maxReach){
 if(!active){s.anchor=null;return null;}
 if(s.id!==id){s.id=id;s.anchor=floorWristTarget(shoulder,desired,floorY,maxReach);}
 if(s.anchor&&Math.hypot(s.anchor.x-shoulder.x,s.anchor.y-shoulder.y,s.anchor.z-shoulder.z)>maxReach+.002)s.anchor=null;
 return s.anchor;
}
