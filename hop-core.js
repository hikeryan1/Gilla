// Original motion lab: an open-air palm stroke propels a short virtual arc.
// Hand recognition does not depend on arm height or rendered hand contact.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const hand=()=>({samples:{hand:null,pose:null},source:null,space:null,last:null,drive:0,peak:0,fired:false,quiet:0,recovery:0,arrival:-Infinity});
export function createHop(){return {hands:[hand(),hand()],stamps:{hand:-Infinity,pose:-Infinity},count:0,height:0,vy:0,vx:0,vz:0,speed:0,active:false,launchTime:-Infinity,launchPower:0,launchHands:0,strokePower:[0,0,0],lastPush:-Infinity,lastObservation:-Infinity,pending:null,events:[]};}
export function resetHop(s){const count=s.count;Object.assign(s,createHop(),{count});}
export function stopHop(s){resetHop(s);}
// Same calibrated, uncorrected arm data that the visual rig receives.
export function hopSample(p,spatial=null){
 if(!p||!Number.isFinite(p.x+p.height+p.depth))return null;
 const d=spatial?.delta;
 return d&&Number.isFinite(d.x+d.y+d.z)?{...d,space:'spatial',blocked:p.blocked,open:p.open,quality:spatial.quality}:{x:p.x*.70,y:p.height*.66,z:p.depth*.82,space:p.space||'image',blocked:p.blocked,open:p.open,quality:p.calibrated?'camera':'estimated'};
}
const fresh=(p,now,ms)=>p&&now-p.arrival<=ms&&now-p.stamp<=300;
function clearStroke(h){h.drive=0;h.peak=0;h.fired=false;h.quiet=0;h.recovery=0;}
export function updateHop(s,source,pair,stamp,now=stamp,opt={}){
 if(!['hand','pose'].includes(source)||!Number.isFinite(stamp)||stamp<=s.stamps[source]||now-stamp>300)return;
 s.stamps[source]=stamp;
 if(opt.move===false){stopHop(s);return;}
 for(let i=0;i<2;i++){
  const h=s.hands[i],raw=pair?.[i];
  h.samples[source]=raw&&Number.isFinite(raw.x+raw.y+raw.z)?{...raw,stamp,arrival:now,source}:null;
  const p=fresh(h.samples.hand,now,128)?h.samples.hand:fresh(h.samples.pose,now,180)?h.samples.pose:null;
  if(!p||p.blocked||opt.blocked?.[i]||opt.steer===i||opt.candidate===i){clearStroke(h);h.last=null;h.source=null;continue;}
  h.arrival=p.arrival;s.lastObservation=Math.max(s.lastObservation,p.arrival);
  if(p.source!==h.source||p.space!==h.space){clearStroke(h);h.source=p.source;h.space=p.space;h.last=p;continue;}
  const q=h.last;if(q&&p.stamp<=q.stamp)continue;
  h.last=p;
  const dt=q?(p.stamp-q.stamp)/1000:0;if(dt<.007||dt>.25){clearStroke(h);continue;}
  const dx=p.x-q.x,dy=p.y-q.y,dz=p.z-q.z,delta=Math.hypot(dx,dy,dz);
  if(delta>.64){clearStroke(h);continue;}
  // A horizontal backward or vertical downward push works at any height.
  // Side-only motions, upward/forward recovery, and tracker jitter do not.
  const back=Math.max(0,dz),down=Math.max(0,-dy),effort=Math.hypot(back,down*.85);
  const opposite=Math.hypot(Math.max(0,-dz),Math.max(0,dy));
  const dead=p.quality==='estimated'?.010:.006;
  const recovery=opposite>dead&&opposite>effort*1.25;
  const purposeful=effort>dead&&effort>Math.abs(dx)*.58&&effort>opposite*1.15;
  if(recovery){h.recovery+=opposite;if(h.recovery>=.017)clearStroke(h);continue;}
  if(!purposeful){h.quiet+=dt;h.drive=Math.max(0,h.drive-dt*.095);if(h.quiet>.17)clearStroke(h);continue;}
  h.quiet=0;h.recovery=0;h.drive+=Math.max(0,effort-dead*.65);
  const speed=Math.min(4,effort/dt);h.peak=Math.max(h.peak,speed);
  if(!h.fired&&h.drive>=.018&&h.peak>=.16){
   h.fired=true;s.events.push({hand:i,time:now,power:power(h,opt),boost:false});
  }else if(h.fired&&effort>.012)s.events.push({hand:i,time:now,power:power(h,opt),boost:true});
 }
}
function power(h,opt){return clamp((h.peak*.29+h.drive*1.8)*clamp(opt.gain??1,.2,4),.12,1.8);}
// A stroke supplies horizontal impulse. The vertical arc stays shallow
// even at high velocity; there is no need for large real-world gestures.
const MAX_SPEED=12.5, GRAVITY=11.2, GROUP_MS=60, CHAIN_MS=350;
const startSpeed=p=>Math.min(MAX_SPEED,3.3+4.7*p);
const lift=p=>1.72+.32*p;
function addForward(s,amount,yaw){
 s.vx-=Math.sin(yaw)*amount;s.vz-=Math.cos(yaw)*amount;
 const speed=Math.hypot(s.vx,s.vz);
 if(speed>MAX_SPEED){s.vx*=MAX_SPEED/speed;s.vz*=MAX_SPEED/speed;}
 s.speed=Math.hypot(s.vx,s.vz);
}
function beginArc(s,p,now){
 s.active=true;s.launchTime=now;s.height=0;s.vy=lift(p);
}
function push(s,e,yaw,now){
 const bit=1<<e.hand,grouped=e.time-s.lastPush<=GROUP_MS&&!(s.launchHands&bit);
 if(grouped){
  // Two simultaneous strokes contribute to one impulse group.
  s.launchHands|=bit;s.strokePower[e.hand]=e.power;
  s.launchPower=Math.max(s.launchPower,e.power);
  addForward(s,.65+.90*e.power,yaw);
  return;
 }
 s.count++;s.lastPush=e.time;s.launchHands=bit;s.launchPower=e.power;
 s.strokePower=[0,0,0];s.strokePower[e.hand]=e.power;
 if(!s.active){
  s.vx=s.vz=0;addForward(s,startSpeed(e.power),yaw);
  beginArc(s,e.power,now);s.pending=null;
 }else{
  // No wait for the avatar to land. Every new push accelerates right away.
  // A real, recent mid-air push can carry that momentum across a landing.
  addForward(s,1.9+2.9*e.power,yaw);
  s.pending={time:e.time,power:e.power};
 }
}
function enhance(s,e,yaw,now){
 if(!s.active||!(s.launchHands&(1<<e.hand)))return;
 const previous=s.strokePower[e.hand]||0;
 if(e.power<=previous)return;
 s.strokePower[e.hand]=e.power;s.launchPower=Math.max(s.launchPower,e.power);
 addForward(s,4.7*(e.power-previous),yaw);
 if(s.pending&&now-s.pending.time<=CHAIN_MS)s.pending.power=Math.max(s.pending.power,e.power);
}
export function manualHop(s,now,power=.55){s.events.push({hand:2,time:now,power:clamp(power,.12,1.8),boost:false,manual:true});s.lastObservation=now;}
export function stepHop(s,now,dt,yaw,enabled=true){
 if(!enabled){resetHop(s);return {x:0,z:0,height:0,speed:0};}
 if(now-s.lastObservation>460){s.vx=s.vz=0;s.pending=null;}
 for(const e of s.events.splice(0)){
  if(now-e.time>150)continue;
  if(e.boost)enhance(s,e,yaw,now);else push(s,e,yaw,now);
 }
 let x=0,z=0;
 const n=Math.max(1,Math.ceil(clamp(dt,0,.075)*120)),step=clamp(dt,0,.075)/n;
 for(let i=0;i<n;i++){
  let remaining=step;
  while(s.active&&remaining>1e-8){
   const land=(s.vy+Math.sqrt(s.vy*s.vy+2*GRAVITY*Math.max(0,s.height)))/GRAVITY;
   const t=Math.min(remaining,land);
   x+=s.vx*t;z+=s.vz*t;s.height+=s.vy*t-.5*GRAVITY*t*t;s.vy-=GRAVITY*t;
   remaining-=t;
   if(land<=t+1e-7){
    const next=s.pending;s.pending=null;
    if(next&&now-next.time<=CHAIN_MS&&Math.hypot(s.vx,s.vz)>.15){
     // One bounded continuation, earned by an additional push. Preserve
     // speed and do not add a second impulse or count for the same event.
     beginArc(s,next.power,now);
    }else{s.active=false;s.height=s.vy=s.vx=s.vz=0;}
   }
  }
 }
 s.speed=Math.hypot(s.vx,s.vz);
 return {x,z,height:Math.max(0,s.height),speed:s.speed};
}
export function hopLabel(s,now){return s.active?'Hop · '+s.speed.toFixed(1)+' m/s':now-s.lastObservation<250?'Ready · '+s.count+' pushes':'Waiting for hands';}
