// Original long-armed creature. Compact torso and short lower limbs,
// proportioned to reach the virtual floor without moving the camera.
export const APE_EYE_HEIGHT=1.24;
export function apeBodyPose(eye=APE_EYE_HEIGHT,crouch=0,phase=0,walking=false,tuck=0){
 tuck=Math.max(0,Math.min(1,tuck));
 const ground=-eye,hipY=ground+.40-.08*crouch,raw={};
 for(let i=0;i<2;i++){
  const side=i===0?-1:1,stride=walking?Math.sin(phase+(i?Math.PI:0)):0;
  raw[23+i]={x:side*.17,y:hipY,z:.10};
  raw[25+i]={x:side*.19,y:ground+.22+.055*tuck,z:-.035+stride*.045-.055*tuck};
  raw[27+i]={x:side*.20,y:ground+.075+.10*tuck,z:.10+stride*.07-.025*tuck};
  raw[31+i]={x:side*.20,y:ground+.055+.10*tuck,z:.025+stride*.07-.025*tuck};
 }
 return raw;
}
export function apeUpperBody(eye=APE_EYE_HEIGHT,crouch=0){
 const y=-eye+.87-.17*crouch;
 return {chest:{x:0,y:y-.09,z:.08},neck:{x:0,y:y+.16,z:.06},shoulders:[{x:-.30,y,z:.07},{x:.30,y,z:.07}]};
}
