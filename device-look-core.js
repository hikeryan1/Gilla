// DeviceOrientation's intrinsic Z-X'-Y'' rotations converted to the world
// direction of the back of the display. Only yaw/pitch drive the camera;
// display roll never rolls the virtual horizon.
const rad=Math.PI/180;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function deviceAngles({alpha,beta,gamma}={}){
 if(![alpha,beta,gamma].every(Number.isFinite))return null;
 const a=alpha*rad,b=beta*rad,g=gamma*rad;
 const x=-Math.cos(a)*Math.sin(g)-Math.sin(a)*Math.sin(b)*Math.cos(g);
 const y=-Math.cos(b)*Math.cos(g);
 const z=Math.sin(a)*Math.sin(g)-Math.cos(a)*Math.sin(b)*Math.cos(g);
 const horizontal=Math.hypot(x,z);
 return {yaw:horizontal>.13?Math.atan2(-x,-z):null,pitch:Math.atan2(y,horizontal),horizontal};
}
export const deviceLookActive=s=>s.enabled&&s.ready;
export function createDeviceLook(){
 return {enabled:false,level:false,ready:false,anchor:true,screen:null,lastYaw:null,lastAt:-Infinity,
  sample:null,baseSensorPitch:0,baseViewPitch:0,targetYaw:0,targetPitch:0};
}
function anchor(s,view,angles=null){
 s.targetYaw=view.yaw;s.targetPitch=view.pitch;s.baseViewPitch=view.pitch;
 s.lastYaw=angles?.yaw??null;s.baseSensorPitch=angles?.pitch??0;s.anchor=!angles;
}
export function enableDeviceLook(s,enabled,view,level=false){
 Object.assign(s,createDeviceLook(),{enabled,level});anchor(s,view);
}
// Recenter without changing the player's current virtual heading.
export function recenterDeviceLook(s,view){
 anchor(s,view,s.sample);
}
export function invalidateDeviceLook(s,view){
 s.sample=null;anchor(s,view);
}
export function updateDeviceLook(s,sample,at,screen,view){
 if(!s.enabled||!Number.isFinite(at)||at<s.lastAt)return false;
 const angles=deviceAngles(sample);if(!angles)return false;
 if(s.level&&angles.horizontal<.25)angles.yaw=null;
 const reset=s.anchor||s.screen!==screen;
 const dt=at-s.lastAt;s.lastAt=at;s.sample=angles;s.screen=screen;s.ready=true;
 if(reset){anchor(s,view,angles);return true;}
 if(angles.yaw!==null&&s.lastYaw!==null){
  const dy=wrap(angles.yaw-s.lastYaw);
  // Ignore implausible one-frame compass rebases, not normal continuous turns.
  if(!(dt<60&&Math.abs(dy)>1.75))s.targetYaw+=dy;
 }
 s.lastYaw=angles.yaw;
 // Level mode sets the neutral horizon at calibration; subsequent tilt
 // is still reflected in pitch. Yaw is independently projected onto the floor.
 s.targetPitch=clamp(s.baseViewPitch+angles.pitch-s.baseSensorPitch,-1.53,1.30);
 return true;
}
export function consumeDeviceLook(s,dt,view){
 if(!deviceLookActive(s))return {active:false,yaw:0,pitch:0};
 const k=1-Math.exp(-clamp(dt,0,.1)*25);
 const dy=s.targetYaw-view.yaw,dp=s.targetPitch-view.pitch;
 return {active:true,yaw:Math.abs(dy)<.0025?0:dy*k,pitch:Math.abs(dp)<.0025?0:dp*k};
}
