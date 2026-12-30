// One-hand thumb/index circle acts as a mouse-like grab of the view.
// Gesture classification and drag math are independent of the renderer.
import {clamp,palmSize} from './tracking-core.js?v=0.6.0';
function circleGeometry(points,aspect,latched,metric=false){
 if(points?.length!==21||!points.every(p=>Number.isFinite(p.x+p.y)&&(!metric||Number.isFinite(p.z))))return false;
 const d=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y,metric?a.z-b.z:0);
 const size=metric?(d(points[0],points[9])+d(points[5],points[17]))*.5:palmSize(points,aspect);
 if(!Number.isFinite(size)||size<(metric?.005:.003))return false;
 // Thumb and index contact, with at least two other fingers extended.
 // Unlike a normal fist/power grip this is an intentional camera clutch.
 if(d(points[4],points[8])/size>(latched?.46:.34))return false;
 let extended=0;
 for(const [base,mid,tip] of [[9,10,12],[13,14,16],[17,18,20]]){
  if(d(points[tip],points[0])>d(points[mid],points[0])*(latched?1.01:1.06)&&d(points[tip],points[base])>size*(latched?.46:.52))extended++;
 }
 return extended>=2;
}
export function circlePose(points,aspect=4/3,latched=false,world=null){
 return circleGeometry(points,aspect,latched)||circleGeometry(world,1,latched,true);
}
export function createCircleDrag(){return {owner:null,candidate:null,start:null,lastPoint:null,lastStamp:-Infinity,received:-Infinity,pendingYaw:0,pendingPitch:0};}
export function cancelCircleDrag(s){Object.assign(s,createCircleDrag());}
const valid=p=>p&&p.circle&&!p.held&&Number.isFinite(p.x+p.y);
const copy=p=>({x:p.x,y:p.y,space:p.space});
const delta=(v,d)=>Math.abs(v)<=d?0:Math.sign(v)*(Math.abs(v)-d);
export function updateCircleDrag(s,pair,stamp,received=stamp,sensitivity=1.15){
 if(!Number.isFinite(stamp)||!Number.isFinite(received)||stamp<=s.lastStamp)return false;
 if(received-stamp>350){cancelCircleDrag(s);return false;}
 if(s.owner!==null){
  const p=pair?.[s.owner];
  if(!valid(p)){cancelCircleDrag(s);return false;}
  const previous=s.lastPoint,dt=(stamp-s.lastStamp)/1000;
  s.received=received;s.lastStamp=stamp;
  // Never rotate when the underlying coordinate frame changes or a hand was
  // missing long enough that its prior point cannot be trusted.
  if(!previous||p.space!==previous.space||dt>.32){s.lastPoint=copy(p);s.pendingYaw=s.pendingPitch=0;return true;}
  const dx=p.x-previous.x,dy=p.y-previous.y;
  if(Math.hypot(dx,dy)>.68){s.lastPoint=copy(p);s.pendingYaw=s.pendingPitch=0;return true;}
  // Preserve tiny motion in the anchor until it exceeds the jitter threshold.
  const x=delta(dx,.010),y=delta(dy,.006);
  if(x)s.lastPoint.x=p.x;
  if(y)s.lastPoint.y=p.y;
  // Horizontal travel is intentionally much faster; vertical aim stays precise.
  const g=clamp(sensitivity,.25,2.20);
  s.pendingYaw=clamp(s.pendingYaw+clamp(x*4.9*g,-1.20,1.20),-1.80,1.80);
  s.pendingPitch=clamp(s.pendingPitch+clamp(-y*1.05*clamp(g,.35,1.55),-.28,.28),-.45,.45);
  return true;
 }
 const eligible=[0,1].filter(i=>valid(pair?.[i]));
 s.lastStamp=stamp;s.received=received;
 if(eligible.length!==1){s.candidate=null;s.start=null;return false;}
 const i=eligible[0],p=pair[i];
 if(s.candidate!==i||!s.start||p.space!==s.start.point.space||stamp-s.start.t>240){
  s.candidate=i;s.start={t:stamp,point:copy(p)};return false;
 }
 // A short two-observation clutch filters intermittent false contacts without
 // waiting for a slow hold or moving the camera at the instant of contact.
 if(stamp-s.start.t>=15){s.owner=i;s.lastPoint=copy(p);s.candidate=null;s.start=null;return true;}
 return false;
}
export function consumeCircleDrag(s,now,dt){
 if(s.owner===null||now-s.received>300){if(s.owner!==null)cancelCircleDrag(s);return {yaw:0,pitch:0};}
 const f=1-Math.exp(-Math.max(0,dt)*44);
 const yaw=s.pendingYaw*f,pitch=s.pendingPitch*f;
 s.pendingYaw-=yaw;s.pendingPitch-=pitch;
 return {yaw,pitch};
}
