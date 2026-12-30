// Virtual locomotion bounds: a confirmed palm stroke launches one small
// ballistic arc. The game owns gravity and landing; this module owns the
// direction, finite travel budget, stroke grouping, and chain momentum.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const MAX_BOUND_SPEED=9.2,MAX_BOUND_LIFT=2.02;
export function createBoundDrive(serial=0){
 return {seenSerial:serial,seenEarned:0,active:false,cancelled:false,queued:null,heading:0,elapsed:0,duration:0,launchedAt:-Infinity,landedAt:-Infinity,speed:0,peakSpeed:0,carry:0,count:0};
}
const clearTravel=w=>{w.pending=w.speed=w.targetSpeed=0;};
export function resetBoundDrive(s,serial=0){Object.assign(s,createBoundDrive(serial));}
export function cancelBoundDrive(s,walk){
 // Do not snap the body down in midair. Finish gravity naturally, without
 // spending travel or scheduling another hop.
 s.cancelled=true;s.queued=null;s.speed=s.carry=0;s.seenSerial=walk.serial;s.seenEarned=walk.totalEarned||0;clearTravel(walk);
}
export function stepBoundDrive(s,walk,now,dt,{grounded=true,enabled=true,heading=0}={}){
 const d=clamp(dt,0,.075);
 const allowed=enabled&&walk.jump.phase==='idle'&&now-walk.lastObservation<=320;
 const newStroke=walk.serial>s.seenSerial;
 const earned=Math.max(0,(walk.totalEarned||0)-s.seenEarned);s.seenEarned=walk.totalEarned||0;
 if(newStroke){
  s.seenSerial=walk.serial;
  if(allowed&&walk.pending>.001&&now-walk.lastStroke<260){
   // Simultaneous hands may arrive one camera frame apart: they strengthen
   // one bound, rather than causing a second involuntary hop.
   if(!s.active||now-s.launchedAt>95)s.queued={at:now,heading,reserve:Math.min(walk.pending,Math.max(s.queued?.reserve||0,.14,earned*.85))};
  }
 }
 if(s.active&&grounded){
  s.carry=s.cancelled?0:Math.min(6.7,s.peakSpeed*.68);
  s.active=false;s.cancelled=false;s.landedAt=now;s.speed=0;
  // A sustained stroke does not generate unrequested additional hops.
  if(!s.queued)clearTravel(walk);
 }
 if(!allowed){
  cancelBoundDrive(s,walk);
  return {distance:0,lift:0,heading:s.heading,active:s.active};
 }
 if(s.queued&&s.active&&!newStroke&&earned>0)s.queued.reserve=Math.min(1.35,walk.pending,s.queued.reserve+earned*.60);
 if(s.queued&&now-s.queued.at>380){s.queued=null;if(!s.active)clearTravel(walk);}
 let lift=0;
 if(!s.active&&grounded&&s.queued&&walk.pending>.001){
  const queue=s.queued;s.queued=null;s.active=true;s.cancelled=false;s.heading=queue.heading;s.elapsed=0;s.launchedAt=now;s.count++;
  // Modest lift, mostly forward velocity. Travel still comes exclusively
  // from the existing measured-stroke distance budget.
  lift=clamp(1.34+walk.targetSpeed*.062+Math.min(2,walk.pending)*.07,1.34,MAX_BOUND_LIFT);
  s.duration=2*lift/9.8;
  const carry=now-s.landedAt<260?s.carry:0;
  s.speed=clamp(Math.max(1.65,walk.targetSpeed*.84,walk.pending*5.2,carry+.55),0,MAX_BOUND_SPEED);
  s.peakSpeed=s.speed;
 }
 if(!s.active){
  // No stroke event, no movement. Remaining increments from the last
  // completed stroke cannot produce sliding beyond landing.
  if(!s.queued)clearTravel(walk);
  return {distance:0,lift,heading:s.heading,active:false};
 }
 s.elapsed+=d;
 if(s.cancelled)return {distance:0,lift:0,heading:s.heading,active:true};
 const available=Math.max(0,walk.pending-(s.queued?.reserve||0));
 if(available<=.001){
  walk.speed=0;s.speed*=Math.exp(-d*17);
  return {distance:0,lift,heading:s.heading,active:true};
 }
 // Accelerate quickly at launch, then retain horizontal speed during the
 // short airtime. Brake near touchdown unless another stroke is queued.
 const flightLeft=Math.max(.045,s.duration-s.elapsed);
 const brake=s.queued?1:clamp(flightLeft/(s.duration*.24),.36,1);
 const desire=clamp(Math.max(1.3,walk.targetSpeed*1.10,available/(flightLeft+.06),s.speed*.90)*brake,0,MAX_BOUND_SPEED);
 s.speed+=(desire-s.speed)*(1-Math.exp(-d*(desire>s.speed?30:14)));
 s.peakSpeed=Math.max(s.peakSpeed,s.speed);
 const distance=Math.min(available,s.speed*d);
 walk.pending=Math.max(0,walk.pending-distance);walk.speed=s.speed;
 walk.targetSpeed*=Math.exp(-d*2.2);
 return {distance,lift,heading:s.heading,active:true};
}
export function boundTuck(s){
 return s.active?Math.sin(Math.PI*clamp(s.elapsed/Math.max(.01,s.duration),0,1))*.85:0;
}
