// Upright body follows tracked hips and knees independently from camera pitch.
const v=(x,y,z)=>({x,y,z});
const add=(a,b,k=1)=>v(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k);
const sub=(a,b)=>add(a,b,-1);
const len=p=>Math.hypot(p.x,p.y,p.z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const unit=(p,fallback)=>len(p)>.025?add(v(0,0,0),p,1/len(p)):fallback;
export function lowerBodyPose(points,eyeHeight=1.65,crouch=0,phase=0,walking=false){
 const ground=-eyeHeight,hipY=clamp(ground+.86-.25*crouch,-1.4,-.44),out={};
 for(let i=0;i<2;i++){
  const side=i===0?-1:1,hipId=23+i,kneeId=25+i,ankleId=27+i;
  const h=points?.[hipId],k=points?.[kneeId],a=points?.[ankleId];
  const hip=v(side*.15,hipY,.10);
  const stride=walking?Math.sin(phase+(i===0?0:Math.PI)):0;
  const dir=h&&k?unit(sub(k,h),v(0,-1,0)):unit(v(0,-1,-Math.max(0,stride)*.7-.30*crouch),v(0,-1,0));
  const knee=add(hip,dir,.41);
  const shin=k&&a?unit(sub(a,k),v(0,-1,0)):unit(v(0,-1,.18+Math.max(0,stride)*.25),v(0,-1,0));
  const ankle=add(knee,shin,.40);
  // A missing foot is estimated from the knee; never claim it was measured.
  ankle.y=Math.max(ground+.075,ankle.y);
  if(!h||!k){ankle.y=ground+.075+Math.max(0,stride)*.12;knee.y=Math.max(ground+.32,knee.y);}
  out[hipId]=hip;out[kneeId]=knee;out[ankleId]=ankle;out[31+i]=add(ankle,v(0,-.027,-.11));
 }
 return out;
}
// Torso and both arms use this same shoulder attachment, regardless of gaze.
export function upperBodyPose(hip){
 const y=hip.y+.50,z=.10;
 return {chest:v(hip.x,y-.07,z),neck:v(hip.x,y+.10,z),shoulders:[v(hip.x-.20,y,z),v(hip.x+.20,y,z)]};
}
// Convert the existing body-scaled landmark target into the unified
// avatar body frame, never rotating it with camera pitch.
export function wristInBodyFrame(target,shoulder,side){
 return add(shoulder,v((target.x-side*.37)*.79,(target.y+.43)*.79,(target.z+.82)*.86-.04));
}
