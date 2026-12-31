// Camera-relative wrist targets and sample-timed, trigger-gated locomotion.
import {clamp,relativeDepth,projectedX} from './joy-motion-core.js';
export const ROOM={minX:-6.5,maxX:6.5,minZ:-8.5,maxZ:8.5,eye:1.42,maxClimb:2.1};
const SIDES=['left','right'];
const v=(x=0,y=0,z=0)=>({x,y,z});
const norm=a=>Math.hypot(a.x,a.y,a.z);
export const restHand=side=>({x:side==='left'?-.40:.40,y:.80,z:-.66,t:-Infinity});
export function localHand(track,baseline,facing='user'){
 if(!track?.visible||track.partial||!Number.isFinite(track.x)||!Number.isFinite(track.y)||!Number.isFinite(track.area)||track.area<=0)return null;
 const depth=relativeDepth(track.area,baseline),depthSign=facing==='environment'?1:-1;
 const reach=clamp(.85+(depth-1)*.78*depthSign,.35,1.45);
 return {x:(projectedX(track.x,facing)-.5)*1.85,y:ROOM.eye+(.5-track.y)*1.38,z:-reach,t:track.t};
}
// Match the actual viewport projection. Camera pitch moves the measured wrist
// ray, not the shoulder, and never changes the motion classifier.
export function visualWrist(hand,{aspect=1.6,pitch=0,fov=77}={}){
 const half=Math.tan(fov*Math.PI/360),depth=-hand.z;
 const x=hand.x/1.85*2*half*depth*clamp(aspect,.55,2.6);
 const y=(hand.y-ROOM.eye)/1.38*2*half*depth;
 const c=Math.cos(pitch),s=Math.sin(pitch);
 return v(x,ROOM.eye+y*c+depth*s,y*s-depth*c);
}
export function rotateLocal(p,yaw){const c=Math.cos(yaw),s=Math.sin(yaw);return v(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
export function handWorld(pos,local,yaw){const r=rotateLocal(local,yaw);return v(pos.x+r.x,pos.y+r.y,pos.z+r.z);}
// Trigger extension preserves wrist direction but stretches only the selected arm.
export function extendedWrist(shoulder,target,length,amount=1){
 const d=v(target.x-shoulder.x,target.y-shoulder.y,target.z-shoulder.z);
 const n=norm(d),reach=Math.min(n,length-.001);
 const axis=n>.02?v(d.x/n,d.y/n,d.z/n):v(0,-.6,-.8);
 const extension=clamp(amount,0,1),extended=reach+(length-.003-reach)*extension;
 return v(shoulder.x+axis.x*extended,shoulder.y+axis.y*extended,shoulder.z+axis.z*extended);
}
export function createRoomState(){return {
 pos:v(0,0,3.5),velocity:v(),hands:{left:null,right:null},
 visualHands:{left:restHand('left'),right:restHand('right')},lastVisible:{left:-Infinity,right:-Infinity},
 contacts:{left:null,right:null},extension:{left:0,right:0},travel:0,climbing:false,
 hop:null,queued:null,hopCount:0
};}
export function resetRoom(s){Object.assign(s,createRoomState());}
export function startAtClimbingWall(s){resetRoom(s);s.pos.z=ROOM.minZ+1.25;}
function surfaceFor(s,local,yaw){
 const pos=s.pos,p=handWorld(pos,local,yaw);
 if(!s.hop&&Math.abs(pos.x)<2.65&&pos.z<ROOM.minZ+2.2&&Math.cos(yaw)>.35&&Math.abs(p.x)<3.0)return 'wall';
 return s.hop||pos.y<.2?'floor':null;
}
const dead=(value,threshold)=>Math.abs(value)<threshold?0:value-Math.sign(value)*threshold;
function boundPosition(p){p.x=clamp(p.x,ROOM.minX+.32,ROOM.maxX-.32);p.z=clamp(p.z,ROOM.minZ+.32,ROOM.maxZ-.32);p.y=clamp(p.y,0,ROOM.maxClimb);}
function approach(a,b,dt,rate,maxSpeed=Infinity){const diff=v(b.x-a.x,b.y-a.y,b.z-a.z),d=norm(diff),f=Math.min(1-Math.exp(-dt*rate),maxSpeed*dt/Math.max(d,.000001));return {x:a.x+diff.x*f,y:a.y+diff.y*f,z:a.z+diff.z*f,t:b.t};}
function newContact(type,hand){
 return {type,last:{...hand},peakY:hand.y,peakAt:hand.t,lowest:hand.y,ready:true,frames:0,peakSpeed:0};
}
// Only the observed vertical screen motion supplies a push. Changes in
// apparent controller size, sideways motion, trigger presses, and drift cannot.
function downStroke(c,hand,prev,dt){
 const dy=hand.y-prev.y;
 if(!c.ready){
  c.lowest=Math.min(c.lowest,hand.y);
  if(hand.y-c.lowest>=.045){c.ready=true;c.peakY=hand.y;c.peakAt=hand.t;c.frames=0;c.peakSpeed=0;}
  return null;
 }
 if(hand.y>c.peakY||hand.t-c.peakAt>270||dy>.004){
  c.peakY=hand.y;c.peakAt=hand.t;c.frames=0;c.peakSpeed=0;return null;
 }
 const drop=c.peakY-hand.y;
 if(dy<-.003){c.frames++;c.peakSpeed=Math.max(c.peakSpeed,-dy/dt);}
 // A decisive downstroke may activate in one frame. Smaller motions must
 // be consistent over two camera intervals to reject jitter.
 if(dy<-.003&&drop>=.029&&c.peakSpeed>=.12&&(c.frames>=2||drop>=.058)){
  c.ready=false;c.lowest=hand.y;
  return clamp(.32+c.peakSpeed*.42+drop*2.7,.35,1.65);
 }
 return null;
}
function launch(s,request){
 const power=request.power;
 const distance=clamp((.22+power*.86)*request.gain*(request.sides.length===2?1.15:1),.30,2.8);
 const duration=clamp(.25+power*.073,.28,.39),height=clamp(.115+power*.085,.14,.255);
 const dir=rotateLocal(v(0,0,-1),request.yaw);
 s.hop={elapsed:0,duration,height,distance,dir,sides:[...request.sides],blocked:false};
 s.pos.y=0;s.hopCount++;
}
function advanceHop(s,dt,allow,trigger){
 const h=s.hop;if(!h)return false;
 // A launched hop can land on release; loss of tracking/permission stops
 // horizontal travel immediately. There is never unbounded sliding.
 if(!allow||!h.assist&&!h.sides.some(k=>s.hands[k]&&trigger.available?.[k]))h.blocked=true;
 const before=h.elapsed/h.duration;h.elapsed=Math.min(h.duration,h.elapsed+dt);
 const after=h.elapsed/h.duration,step=(after-before)*h.distance;
 if(!h.blocked){s.pos.x+=h.dir.x*step;s.pos.z+=h.dir.z*step;s.velocity.x=h.dir.x*h.distance/h.duration;s.velocity.z=h.dir.z*h.distance/h.duration;}
 else s.velocity=v();
 s.pos.y=4*h.height*after*(1-after);
 if(after>=1){s.pos.y=0;s.velocity=v();s.hop=null;}
 return true;
}
export function roomStep(s,{tracks={},neutral={},trigger={},facing='user',yaw=0,at=0,dt=0,allow=true,sensitivity=1,environment=null,assist=null,assistAllowed=true}={}){
 dt=clamp(dt,0,.065);const old={...s.pos},events=[];let wall=0,wallMove=v();
 const gain=clamp(sensitivity,.65,2.1);
 for(const side of SIDES){
  const local=localHand(tracks[side],neutral[side],facing),fresh=local&&Number.isFinite(local.t)&&at-local.t<=150&&at>=local.t;
  const hand=fresh?local:null;s.hands[side]=hand;
  if(hand){
   const recovering=at-s.lastVisible[side]>150;s.lastVisible[side]=at;
   s.visualHands[side]=approach(s.visualHands[side],hand,dt||1/60,recovering?12:35,4.5);
  }else if(at-s.lastVisible[side]>700)s.visualHands[side]=approach(s.visualHands[side],restHand(side),dt,3,1);
  const held=!!(trigger[side]&&trigger.available?.[side]),gripping=allow&&hand&&held;
  // Input side is independent. The arm extends when held, and smoothly
  // returns to the natural tracked IK pose when the trigger is released.
  s.extension[side]+=(Number(held)-s.extension[side])*(1-Math.exp(-(dt||1/60)*(held?65:24)));
  if(!gripping){s.contacts[side]=null;continue;}
  let c=s.contacts[side],surface=environment?environment.surface(s,hand,yaw):surfaceFor(s,hand,yaw);
  if(c&&(c.type==='floor'&&!s.hop&&s.pos.y>.2||c.type==='wall'&&(environment?surface!=='wall':(s.hop||Math.abs(s.pos.x)>3.1||s.pos.z>ROOM.minZ+2.5||Math.cos(yaw)<.25))))c=s.contacts[side]=null;
  if(!c){if(surface)s.contacts[side]=newContact(surface,hand);continue;}
  if(hand.t===c.last.t)continue;
  const prev=c.last,elapsed=(hand.t-prev.t)/1000,d=v(hand.x-prev.x,hand.y-prev.y,hand.z-prev.z);
  c.last={...hand};
  // Discontinuities or reacquisition establish a fresh baseline, not a stroke.
  if(elapsed>.26||elapsed<=0||Math.abs(d.y)>.48||Math.abs(d.x)>.65){s.contacts[side]=newContact(c.type,hand);continue;}
  if(c.type==='floor'){
   const power=downStroke(c,hand,prev,elapsed);
   if(power!==null)events.push({side,power});
  }else{
   wallMove.x+=-dead(d.x,.007)*1.3*gain;wallMove.y+=Math.max(0,dead(-d.y,.0045))*3.6*gain;wall++;
  }
 }
 const assistClimb=assistAllowed&&assist?.climb&&environment?.surface(s,restHand('left'),yaw)==='wall';
 const activeWall=assistClimb||SIDES.some(k=>s.contacts[k]?.type==='wall');
 s.climbing=activeWall;
 if(s.queued&&(!allow||at-s.queued.at>370||!s.queued.sides.some(k=>s.contacts[k]?.type==='floor')))s.queued=null;
 if(events.length&&allow&&!activeWall){
  const request={power:Math.max(...events.map(e=>e.power)),sides:events.map(e=>e.side),gain,yaw,at};
  if(!s.hop){s.queued=null;launch(s,request);}
  // An alternating deliberate stroke near the landing can chain one next
  // hop. A second hand in the first few milliseconds is part of the same push.
  else if(s.hop.elapsed>.085&&!s.hop.blocked)s.queued=request;
 }
 if(!s.hop&&!s.queued&&!activeWall&&assistAllowed&&Number.isFinite(assist?.yaw)&&!events.length&&s.pos.y<.18){
  launch(s,{power:1.02,gain:clamp(assist.gain??1,.65,1.65),yaw:assist.yaw,sides:[]});s.hop.assist=true;
 }
 if(s.hop){
  advanceHop(s,dt,s.hop.assist?assistAllowed:allow,trigger);
 }else if(s.queued){
  const q=s.queued;s.queued=null;launch(s,q);advanceHop(s,dt,allow,trigger);
 }else if(assistClimb){
  s.pos.y+=dt*1.45;s.velocity=v();
 }else if(activeWall&&allow){
  s.pos.x+=clamp(wallMove.x/Math.max(1,wall),-.20,.20);s.pos.y+=clamp(wallMove.y/Math.max(1,wall),0,.27);s.velocity=v();
 }else{
  s.velocity=v();if(s.pos.y>0)s.pos.y=Math.max(0,s.pos.y-dt*1.25);
 }
 if(environment){
  const moved=environment.resolve(old,s.pos);s.pos.x=moved.x;s.pos.z=moved.z;s.pos.y=clamp(moved.y,0,ROOM.maxClimb);
 }else boundPosition(s.pos);
 s.travel+=Math.hypot(s.pos.x-old.x,s.pos.z-old.z);
 return {contacts:{left:s.contacts.left?.type??null,right:s.contacts.right?.type??null},
   extended:{...s.extension},hopping:!!s.hop,hopCount:s.hopCount,speed:dt>0?Math.hypot(s.pos.x-old.x,s.pos.z-old.z)/dt:0};
}
