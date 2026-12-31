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
export function createRoomState(){return {pos:v(0,0,3.5),velocity:v(),hands:{left:null,right:null},visualHands:{left:restHand('left'),right:restHand('right')},lastVisible:{left:-Infinity,right:-Infinity},contacts:{left:null,right:null},travel:0,climbing:false,lastMoveAt:-Infinity};}
export function resetRoom(s){Object.assign(s,createRoomState());}
export function startAtClimbingWall(s){resetRoom(s);s.pos.z=ROOM.minZ+1.25;}
function surfaceFor(pos,local,yaw){
 const p=handWorld(pos,local,yaw);
 if(Math.abs(pos.x)<2.65&&pos.z<ROOM.minZ+2.2&&Math.cos(yaw)>.35&&Math.abs(p.x)<3.0)return 'wall';
 if(pos.y<.2)return 'floor';
 return null;
}
const dead=(value,threshold)=>Math.abs(value)<threshold?0:value-Math.sign(value)*threshold;
function boundPosition(p){p.x=clamp(p.x,ROOM.minX+.32,ROOM.maxX-.32);p.z=clamp(p.z,ROOM.minZ+.32,ROOM.maxZ-.32);p.y=clamp(p.y,0,ROOM.maxClimb);}
function approach(a,b,dt,rate,maxSpeed=Infinity){const diff=v(b.x-a.x,b.y-a.y,b.z-a.z),d=norm(diff),f=Math.min(1-Math.exp(-dt*rate),maxSpeed*dt/Math.max(d,.000001));return {x:a.x+diff.x*f,y:a.y+diff.y*f,z:a.z+diff.z*f,t:b.t};}
export function roomStep(s,{tracks={},neutral={},trigger={},facing='user',yaw=0,at=0,dt=0,allow=true,sensitivity=1}={}){
 dt=clamp(dt,0,.065);const old={...s.pos};let floor=0,wall=0,floorMove=v(),wallMove=v(),freshFloor=0,lostContact=false;
 for(const side of SIDES){
  const local=localHand(tracks[side],neutral[side],facing),fresh=local&&Number.isFinite(local.t)&&at-local.t<=150&&at>=local.t;
  const hand=fresh?local:null;s.hands[side]=hand;
  if(hand){
   const recovering=at-s.lastVisible[side]>150;s.lastVisible[side]=at;
   s.visualHands[side]=approach(s.visualHands[side],hand,dt||1/60,recovering?12:35,4.5);
  }else if(at-s.lastVisible[side]>700)s.visualHands[side]=approach(s.visualHands[side],restHand(side),dt,3,1);
  const gripping=allow&&hand&&trigger[side]&&trigger.available?.[side];
  if(!gripping){if(s.contacts[side])lostContact=true;s.contacts[side]=null;continue;}
  let c=s.contacts[side];const surface=surfaceFor(s.pos,hand,yaw);
  if(c&&(c.type==='floor'&&s.pos.y>.2||c.type==='wall'&&(Math.abs(s.pos.x)>3.1||s.pos.z>ROOM.minZ+2.5||Math.cos(yaw)<.25)))c=s.contacts[side]=null;
  if(!c){if(surface)s.contacts[side]={type:surface,last:{...hand},lastAt:at,drive:v()};continue;}
  if(hand.t===c.last.t)continue;
  const elapsed=(hand.t-c.last.t)/1000,d=v(hand.x-c.last.x,hand.y-c.last.y,hand.z-c.last.z);
  c.last={...hand};c.lastAt=at;
  if(elapsed>.26||elapsed<=0||norm(d)>.75){c.drive=v();continue;}
  const gain=clamp(sensitivity,.65,2.1),interval=Math.max(elapsed,1/60);
  if(c.type==='floor'){
   freshFloor++;
   // Convert the actual camera sample interval into velocity; no dependence on render FPS.
   // Use the stronger of depth and downward stroke rather than double-counting one motion.
   const backward=Math.max(0,dead(d.z,.0045))*6.2;
   const downward=Math.max(0,dead(-d.y,.0045))*5.8;
   const push=Math.max(backward,downward)+Math.min(backward,downward)*.24;
   const lateral=push>.002?-dead(d.x,.009)*1.05:0;
   const change=rotateLocal(v(lateral*gain/interval,0,-push*gain/interval),yaw);
   const length=norm(change),max=8.6*gain;
   if(length>max){change.x*=max/length;change.z*=max/length;}
   if(push>.002){floorMove.x+=change.x;floorMove.z+=change.z;floor++;}
  }else{
   wallMove.x+=-dead(d.x,.007)*1.3*gain;wallMove.y+=Math.max(0,dead(-d.y,.0045))*3.6*gain;wall++;
  }
 }
 const activeFloor=SIDES.some(k=>s.contacts[k]?.type==='floor'),activeWall=SIDES.some(k=>s.contacts[k]?.type==='wall');
 s.climbing=activeWall;
 if(!allow||!activeFloor&&!activeWall){s.velocity=v();}
 else if(wall){
  const change=v(wallMove.x/wall,wallMove.y/wall,0);
  s.pos.x+=clamp(change.x,-.20,.20);s.pos.y+=clamp(change.y,0,.27);s.velocity=v();
 }else if(floor){
  const bonus=floor===2?1.18:1,dx=floorMove.x/floor*bonus,dz=floorMove.z/floor*bonus;
  // Instant acceleration on a stroke, then continuous movement between camera frames.
  s.velocity.x=dx*.88+s.velocity.x*.12;s.velocity.z=dz*.88+s.velocity.z*.12;s.velocity.y=0;s.lastMoveAt=at;
 }else if(lostContact){s.velocity=v();}
 else if(freshFloor){s.velocity.x*=.30;s.velocity.z*=.30;}
 if(activeFloor&&allow&&!activeWall){
  if(at-s.lastMoveAt>130){s.velocity.x=0;s.velocity.z=0;}
  s.pos.x+=s.velocity.x*dt;s.pos.z+=s.velocity.z*dt;
  const decay=Math.exp(-dt*7);s.velocity.x*=decay;s.velocity.z*=decay;
 }
 if(!activeWall&&s.pos.y>0)s.pos.y=Math.max(0,s.pos.y-dt*1.25);
 boundPosition(s.pos);s.travel+=Math.hypot(s.pos.x-old.x,s.pos.z-old.z);
 return {contacts:{left:s.contacts.left?.type??null,right:s.contacts.right?.type??null},speed:dt>0?Math.hypot(s.pos.x-old.x,s.pos.z-old.z)/dt:0};
}
