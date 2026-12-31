// Original test-room locomotion. Inputs are calibrated controller marker samples, not body motion.
// A virtual contact is required before a pull can change position. Body height never jumps.
import {clamp,relativeDepth,projectedX} from './joy-motion-core.js';
export const ROOM={minX:-6.5,maxX:6.5,minZ:-8.5,maxZ:8.5,eye:1.42,maxClimb:2.1};
const SIDES=['left','right'];
const v=(x=0,y=0,z=0)=>({x,y,z});
const norm=(a)=>Math.hypot(a.x,a.y,a.z);
export function localHand(track,baseline,facing='user'){
 if(!track?.visible||!Number.isFinite(track.x)||!Number.isFinite(track.y)||!Number.isFinite(track.area)||track.area<=0)return null;
 const depth=relativeDepth(track.area,baseline),depthSign=facing==='environment'?1:-1;
 return {x:clamp((projectedX(track.x,facing)-.5)*1.85,-.93,.93),
  y:clamp((.67-track.y)*2.15+.11,.07,1.55),
  z:-clamp(.85+(depth-1)*.78*depthSign,.35,1.45),t:track.t};
}
export function rotateLocal(p,yaw){const c=Math.cos(yaw),s=Math.sin(yaw);return v(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
export function handWorld(pos,local,yaw){const r=rotateLocal(local,yaw);return v(pos.x+r.x,pos.y+r.y,pos.z+r.z);}
export function createRoomState(){return {pos:v(0,0,3.5),velocity:v(),hands:{left:null,right:null},contacts:{left:null,right:null},travel:0,climbing:false,lastMoveAt:-Infinity};}
export function resetRoom(s){Object.assign(s,createRoomState());}
function surfaceFor(pos,local,yaw){
 const p=handWorld(pos,local,yaw);
 // The climbing surface is a clearly marked section of the far wall.
 if(Math.abs(p.x)<2.35&&p.z<=ROOM.minZ+.45&&p.z>=ROOM.minZ-1.4&&p.y>.26&&p.y<4.25)return 'wall';
 if(pos.y<.12&&local.y<=.25)return 'floor';
 return null;
}
const dead=(value,threshold)=>Math.abs(value)<threshold?0:value-Math.sign(value)*threshold;
function boundPosition(p){p.x=clamp(p.x,ROOM.minX+.32,ROOM.maxX-.32);p.z=clamp(p.z,ROOM.minZ+.32,ROOM.maxZ-.32);p.y=clamp(p.y,0,ROOM.maxClimb);}
export function roomStep(s,{tracks={},neutral={},trigger={},facing='user',yaw=0,at=0,dt=0,allow=true,sensitivity=1}={}){
 dt=clamp(dt,0,.055);const old={...s.pos};let floor=0,wall=0,floorMove=v(),wallMove=v();
 for(const side of SIDES){
  const local=localHand(tracks[side],neutral[side],facing),fresh=local&&Number.isFinite(local.t)&&at-local.t<=170&&at>=local.t;
  const hand=fresh?local:null;s.hands[side]=hand;
  const gripping=allow&&hand&&trigger[side]&&trigger.available?.[side];
  if(!gripping){s.contacts[side]=null;continue;}
  let c=s.contacts[side];
  const surface=surfaceFor(s.pos,hand,yaw);
  if(c&&((c.type==='floor'&&(hand.y>.43||s.pos.y>.12))||(c.type==='wall'&&(Math.abs(s.pos.x)>2.85||s.pos.z>ROOM.minZ+2.1))))c=s.contacts[side]=null;
  if(!c){if(surface)s.contacts[side]={type:surface,last:{...hand},lastAt:at};}
  else if(hand.t!==c.last.t){
   const elapsed=(hand.t-c.last.t)/1000,d=v(hand.x-c.last.x,hand.y-c.last.y,hand.z-c.last.z);
   c.last={...hand};c.lastAt=at;
   // Large sample gaps and sudden depth jumps are not valid pushes.
   if(elapsed>.105||elapsed<=0||norm(d)>.46)continue;
   const gain=clamp(sensitivity,.65,2.1);
   if(c.type==='floor'){
    // Motion in the opposite direction of a planted hand; only horizontal.
    const change=rotateLocal(v(-dead(d.x,.004)*2.5*gain,0,-dead(d.z,.007)*3.2*gain),yaw);
    const max=.24*gain;if(norm(change)>max){const q=max/norm(change);change.x*=q;change.z*=q;}
    floorMove.x+=change.x;floorMove.z+=change.z;floor++;
   }else{
    wallMove.x+=-dead(d.x,.005)*1.4*gain;wallMove.y+=-dead(d.y,.005)*2.1*gain;wall++;
   }
  }
 }
 const activeFloor=SIDES.some(k=>s.contacts[k]?.type==='floor'),activeWall=SIDES.some(k=>s.contacts[k]?.type==='wall');
 s.climbing=activeWall;
 if(!allow||!activeFloor&&!activeWall){s.velocity=v();}
 else if(wall){
  const change=v(wallMove.x/wall,wallMove.y/wall,0);
  s.pos.x+=clamp(change.x,-.19,.19);s.pos.y+=clamp(change.y,-.18,.18);s.velocity=v();
 }else if(floor){
  // Average two simultaneous hands, then add a small bimanual boost instead of doubling speed.
  const bonus=floor===2?1.16:1,dx=floorMove.x/floor*bonus,dz=floorMove.z/floor*bonus;
  const maxSpeed=7,elapsed=Math.max(dt,1/30);
  s.velocity.x=clamp(dx/elapsed,-maxSpeed,maxSpeed);s.velocity.z=clamp(dz/elapsed,-maxSpeed,maxSpeed);s.velocity.y=0;
  s.lastMoveAt=at;
 }
 // Integrate a brief, decaying velocity only while contact and fresh measurements remain.
 // Release and loss stop immediately; stationary hands cannot accumulate drift.
 if(activeFloor&&allow&&!activeWall){
  if(at-s.lastMoveAt>115){s.velocity.x=0;s.velocity.z=0;}
  s.pos.x+=s.velocity.x*dt;s.pos.z+=s.velocity.z*dt;
  const decay=Math.exp(-dt*19);s.velocity.x*=decay;s.velocity.z*=decay;
 }
 if(!activeWall&&s.pos.y>0){s.pos.y=Math.max(0,s.pos.y-dt*1.25);}
 boundPosition(s.pos);
 s.travel+=Math.hypot(s.pos.x-old.x,s.pos.z-old.z);
 return {contacts:{left:s.contacts.left?.type??null,right:s.contacts.right?.type??null},speed:dt>0?Math.hypot(s.pos.x-old.x,s.pos.z-old.z)/dt:0};
}
