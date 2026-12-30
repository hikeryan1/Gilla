// Upright body follows tracked hips and knees independently from camera pitch.
const v=(x,y,z)=>({x,y,z});
const add=(a,b,k=1)=>v(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k);
const sub=(a,b)=>add(a,b,-1);
const len=p=>Math.hypot(p.x,p.y,p.z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const unit=(p,fallback)=>len(p)>.025?add(v(0,0,0),p,1/len(p)):fallback;
export function lowerBodyPose(points,eyeHeight=1.65,crouch=0,phase=0,walking=false,floorPush=0){
 const ground=-eyeHeight,stance=clamp(floorPush,0,1),hipY=clamp(ground+Math.max(.15,.86-.25*crouch-.70*stance),-1.58,-.35),out={};
 for(let i=0;i<2;i++){
  const side=i===0?-1:1,hipId=23+i,kneeId=25+i,ankleId=27+i;
  const h=points?.[hipId],k=points?.[kneeId],a=points?.[ankleId];
  const hip=v(side*.15,hipY,.10);
  const stride=walking?Math.sin(phase+(i===0?0:Math.PI)):0;
  const dir=h&&k?unit(sub(k,h),v(0,-1,0)):unit(v(0,-1,-Math.max(0,stride)*.7-.30*crouch),v(0,-1,0));
  let knee=add(hip,dir,.41);
  const shin=k&&a?unit(sub(a,k),v(0,-1,0)):unit(v(0,-1,.18+Math.max(0,stride)*.25),v(0,-1,0));
  let ankle=add(knee,shin,.40);
  // A missing foot is estimated from the knee; never claim it was measured.
  ankle.y=Math.max(ground+.075,ankle.y);
  if(!h||!k){ankle.y=ground+.075+Math.max(0,stride)*.12;knee.y=Math.max(ground+.32,knee.y);}
  if(stance>.001){
   // Procedural bent legs support the low virtual pose with feet on the floor.
   const foot=v(hip.x,ground+.075,.12);
   const diff=sub(foot,hip),d=clamp(len(diff),.016,.809),axis=unit(diff,v(0,-1,0));
   const along=(.41*.41-.40*.40+d*d)/(2*d),height=Math.sqrt(Math.max(0,.41*.41-along*along));
   const pole=v(0,axis.z,-axis.y);const bend=pole.z>0?v(0,-pole.y,-pole.z):pole;
   const bent=add(add(hip,axis,along),bend,height);
   const f=clamp(stance*5,0,1);
   knee=add(knee,sub(bent,knee),f);ankle=add(ankle,sub(foot,ankle),f);
  }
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
