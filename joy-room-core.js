// Calibrated marker input; rendering can hold a stale pose, motion never does.
import {clamp,relativeDepth,projectedX} from './joy-motion-core.js';
export const ROOM={minX:-6.5,maxX:6.5,minZ:-8.5,maxZ:8.5,eye:1.42,maxClimb:2.1};
const SIDES=['left','right'];
const v=(x=0,y=0,z=0)=>({x,y,z});
const norm=a=>Math.hypot(a.x,a.y,a.z);
export const restHand=side=>({x:side==='left'?-.33:.33,y:.93,z:-.76,t:-Infinity});
export function localHand(track,baseline,facing='user'){
 if(!track?.visible||!Number.isFinite(track.x)||!Number.isFinite(track.y)||!Number.isFinite(track.area)||track.area<=0)return null;
 const depth=relativeDepth(track.area,baseline),depthSign=facing==='environment'?1:-1;
 return {x:clamp((projectedX(track.x,facing)-.5)*1.85,-.93,.93),y:clamp((.67-track.y)*2.15+.11,.07,1.55),z:-clamp(.85+(depth-1)*.78*depthSign,.35,1.45),t:track.t};
}
export function rotateLocal(p,yaw){const c=Math.cos(yaw),s=Math.sin(yaw);return v(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
export function handWorld(pos,local,yaw){const r=rotateLocal(local,yaw);return v(pos.x+r.x,pos.y+r.y,pos.z+r.z);}
export function createRoomState(){return {pos:v(0,0,3.5),velocity:v(),hands:{left:null,right:null},visualHands:{left:restHand('left'),right:restHand('right')},lastVisible:{left:-Infinity,right:-Infinity},contacts:{left:null,right:null},travel:0,climbing:false,lastMoveAt:-Infinity};}
export function resetRoom(s){Object.assign(s,createRoomState());}
export function startAtClimbingWall(s){resetRoom(s);s.pos.z=ROOM.minZ+1.25;}
function surfaceFor(pos,local,yaw){
 const p=handWorld(pos,local,yaw);
 // Grip a reachable marked virtual wall, without requiring a precise camera height.
 if(Math.abs(pos.x)<2.65&&pos.z<ROOM.minZ+2.2&&Math.cos(yaw)>.35&&Math.abs(p.x)<3.0)return 'wall';
 if(pos.y<.2)return 'floor'; // Grip anywhere comfortable; the virtual palm plants on the floor.
 return null;
}
const dead=(value,threshold)=>Math.abs(value)<threshold?0:value-Math.sign(value)*threshold;
function boundPosition(p){p.x=clamp(p.x,ROOM.minX+.32,ROOM.maxX-.32);p.z=clamp(p.z,ROOM.minZ+.32,ROOM.maxZ-.32);p.y=clamp(p.y,0,ROOM.maxClimb);}
function approach(a,b,dt,rate){const f=1-Math.exp(-dt*rate);return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f,t:b.t};}
export function roomStep(s,{tracks={},neutral={},trigger={},facing='user',yaw=0,at=0,dt=0,allow=true,sensitivity=1}={}){
 dt=clamp(dt,0,.065);const old={...s.pos};let floor=0,wall=0,floorMove=v(),wallMove=v();
 for(const side of SIDES){
  const local=localHand(tracks[side],neutral[side],facing),fresh=local&&Number.isFinite(local.t)&&at-local.t<=190&&at>=local.t;
  const hand=fresh?local:null;s.hands[side]=hand;
  if(hand){s.lastVisible[side]=at;s.visualHands[side]=approach(s.visualHands[side],hand,dt||1/60,30);}
  else if(at-s.lastVisible[side]>700)s.visualHands[side]=approach(s.visualHands[side],restHand(side),dt,5);
  // The held/displayed pose never grants contact or contributes to locomotion.
  const gripping=allow&&hand&&trigger[side]&&trigger.available?.[side];
  if(!gripping){s.contacts[side]=null;continue;}
  let c=s.contacts[side];
  const surface=surfaceFor(s.pos,hand,yaw);
  if(c&&(c.type==='floor'&&s.pos.y>.2||c.type==='wall'&&(Math.abs(s.pos.x)>3.1||s.pos.z>ROOM.minZ+2.5||Math.cos(yaw)<.25)))c=s.contacts[side]=null;
  if(!c){if(surface)s.contacts[side]={type:surface,last:{...hand},lastAt:at};}
  else if(hand.t!==c.last.t){
   const elapsed=(hand.t-c.last.t)/1000,d=v(hand.x-c.last.x,hand.y-c.last.y,hand.z-c.last.z);
   c.last={...hand};c.lastAt=at;
   // Accept moderate low-FPS movement and reject only very stale or implausible jumps.
   if(elapsed>.26||elapsed<=0||norm(d)>.75)continue;
   const gain=clamp(sensitivity,.65,2.1);
   if(c.type==='floor'){
    // A backward depth stroke OR a downward stroke drives along the view direction.
    // Raising / reaching forward resets a stroke without moving the avatar.
    const push=Math.max(0,dead(d.z,.0035))*4.8+Math.max(0,dead(-d.y,.006))*3.25;
    const lateral=push>.001?-dead(d.x,.007)*1.15:0;
    const change=rotateLocal(v(lateral*gain,0,-push*gain),yaw),max=.42*gain;
    if(norm(change)>max){const q=max/norm(change);change.x*=q;change.z*=q;}
    floorMove.x+=change.x;floorMove.z+=change.z;floor++;
   }else{
    wallMove.x+=-dead(d.x,.007)*1.3*gain;wallMove.y+=Math.max(0,dead(-d.y,.0035))*3.3*gain;wall++;
   }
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
  const maxSpeed=9,elapsed=Math.max(dt,1/30);
  s.velocity.x=clamp(dx/elapsed,-maxSpeed,maxSpeed);s.velocity.z=clamp(dz/elapsed,-maxSpeed,maxSpeed);s.velocity.y=0;s.lastMoveAt=at;
 }
 if(activeFloor&&allow&&!activeWall){
  if(at-s.lastMoveAt>150){s.velocity.x=0;s.velocity.z=0;}
  s.pos.x+=s.velocity.x*dt;s.pos.z+=s.velocity.z*dt;
  const decay=Math.exp(-dt*13);s.velocity.x*=decay;s.velocity.z*=decay;
 }
 if(!activeWall&&s.pos.y>0)s.pos.y=Math.max(0,s.pos.y-dt*1.25);
 boundPosition(s.pos);s.travel+=Math.hypot(s.pos.x-old.x,s.pos.z-old.z);
 return {contacts:{left:s.contacts.left?.type??null,right:s.contacts.right?.type??null},speed:dt>0?Math.hypot(s.pos.x-old.x,s.pos.z-old.z)/dt:0};
}
