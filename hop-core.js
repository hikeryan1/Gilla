// Original motion lab: an open-air palm stroke propels a short virtual arc.
// Hand recognition does not depend on arm height or rendered hand contact.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const hand=()=>({samples:{hand:null,pose:null},source:null,space:null,last:null,drive:0,peak:0,fired:false,quiet:0,recovery:0,noise:.004,anchor:null,steps:0,boostSteps:0,lastBoost:null,arrival:-Infinity});
export function createHop(){return {hands:[hand(),hand()],stamps:{hand:-Infinity,pose:-Infinity},count:0,height:0,vy:0,vx:0,vz:0,speed:0,active:false,launchTime:-Infinity,launchPower:0,launchHands:0,strokePower:[0,0,0],lastPush:-Infinity,lastObservation:-Infinity,pending:null,events:[]};}
export function resetHop(s){const count=s.count;Object.assign(s,createHop(),{count});}
export function stopHop(s){resetHop(s);}
// Same calibrated, uncorrected arm data that the visual rig receives.
export function hopSample(p,spatial=null){
 if(!p||!Number.isFinite(p.x+p.height+p.depth))return null;
 const d=spatial?.delta;
 // Independent image-space wrist and apparent palm size help reject
 // depth corrections that move a virtual wrist but not the observed hand.
 const ref={x:p.x*.70,y:p.height*.66,z:p.depth*.82,poseZ:p.poseDepth,poseStamp:p.poseStamp};
 return d&&Number.isFinite(d.x+d.y+d.z)?{...d,ref,space:'spatial',blocked:p.blocked,open:p.open,quality:spatial.quality}:{...ref,ref,space:p.space||'image',blocked:p.blocked,open:p.open,quality:p.calibrated?'camera':'estimated'};
}
const fresh=(p,now,ms)=>p&&now-p.arrival<=ms&&now-p.stamp<=300;
function clearStroke(h){h.drive=0;h.peak=0;h.fired=false;h.quiet=0;h.recovery=0;h.anchor=null;h.steps=0;h.boostSteps=0;h.lastBoost=null;}
function confidence(p){return p.quality==='fused'?0:p.quality==='estimated'||p.quality==='palm-depth'?2:1;}
function evidence(a,b){
 const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
 const down=Math.max(0,-y)*.85,back=Math.max(0,z),advance=Math.hypot(back,down);
 const reverse=Math.hypot(Math.max(0,-z),Math.max(0,y));
 return {advance,reverse,side:Math.abs(x)};
}
function corroborated(a,b){
 if(!a?.ref||!b?.ref)return true; // pure core clients may provide calibrated points only
 const real=evidence(a.ref,b.ref),virtual=evidence(a,b);
 // A rendered/estimated depth jump with no corresponding change in the
 // raw camera evidence is not a push. A fresh body-depth change can
 // corroborate a straight rearward stroke without a large 2D displacement.
 const pose=Number.isFinite(a.ref.poseZ+b.ref.poseZ)&&b.ref.poseStamp>a.ref.poseStamp&&Math.abs(b.stamp-b.ref.poseStamp)<180
  ?Math.max(0,b.ref.poseZ-a.ref.poseZ):0;
 return Math.max(real.advance,pose)>=Math.max(.012,Math.min(.032,virtual.advance*.22))&&real.reverse<Math.max(.045,real.advance*1.2,pose);
}
export function updateHop(s,source,pair,stamp,now=stamp,opt={}){
 if(!['hand','pose'].includes(source)||!Number.isFinite(stamp)||stamp<=s.stamps[source]||now-stamp>300)return;
 s.stamps[source]=stamp;
 if(opt.move===false){stopHop(s);return;}
 for(let i=0;i<2;i++){
  const h=s.hands[i],raw=pair?.[i];
  h.samples[source]=raw&&Number.isFinite(raw.x+raw.y+raw.z)?{...raw,stamp,arrival:now,source}:null;
  const p=fresh(h.samples.hand,now,128)?h.samples.hand:fresh(h.samples.pose,now,180)?h.samples.pose:null;
  if(!p||p.blocked||p.open===false||opt.blocked?.[i]||opt.steer===i||opt.candidate===i){clearStroke(h);h.last=null;h.source=null;continue;}
  h.arrival=p.arrival;s.lastObservation=Math.max(s.lastObservation,p.arrival);
  if(p.source!==h.source||p.space!==h.space){clearStroke(h);h.source=p.source;h.space=p.space;h.last=p;continue;}
  const q=h.last;if(q&&p.stamp<=q.stamp)continue;
  h.last=p;
  const dt=q?(p.stamp-q.stamp)/1000:0;if(dt<.007||dt>.25){clearStroke(h);continue;}
  const delta=Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
  // Re-baseline discontinuous tracker corrections and depth-source changes.
  if(delta>Math.min(.34,.09+4.3*dt)||p.quality!==q.quality&&delta>.055){clearStroke(h);continue;}
  const level=confidence(p),dead=[.0045,.007,.010][level],minTravel=Math.max([.035,.048,.065][level],h.noise*3.5);
  const d=evidence(q,p),effort=d.advance;
  const recovery=d.reverse>dead&&d.reverse>effort*1.22;
  const purposeful=effort>dead&&effort>d.side*.58&&effort>d.reverse*1.15;
  if(recovery){
   // Any meaningful reversal cancels an unconfirmed candidate. A fired
   // stroke re-arms only after a genuine return, never from one jitter frame.
   if(!h.fired){h.noise=h.noise*.84+Math.min(.030,d.reverse)*.16;clearStroke(h);continue;}
   h.recovery+=d.reverse;h.boostSteps=0;
   if(h.recovery>=.017)clearStroke(h);
   continue;
  }
  if(!purposeful){
   h.quiet+=dt;h.boostSteps=0;h.noise=Math.max(.004,h.noise*Math.exp(-dt*.9));
   if(!h.fired&&h.quiet>.055||h.fired&&h.quiet>.18)clearStroke(h);
   continue;
  }
  if(!h.fired&&(!h.anchor||p.stamp-h.anchor.stamp>220)){
   clearStroke(h);h.anchor=q;
  }
  // A valid stroke needs at least two consistently directed intervals,
  // enough net displacement, and corroboration from raw camera evidence.
  h.quiet=0;h.recovery=0;h.steps++;
  h.drive+=Math.max(0,effort-dead*.45);
  h.peak=Math.max(h.peak,Math.min(4,effort/dt));
  const net=evidence(h.anchor??q,p);
  if(!h.fired&&h.steps>=2&&net.advance>=minTravel&&net.advance>net.reverse*1.35&&net.advance>net.side*.64&&h.peak>=.16&&corroborated(h.anchor,p)){
   h.fired=true;h.noise=Math.max(.004,h.noise*.85);h.lastBoost=p;h.boostSteps=0;
   s.events.push({hand:i,time:now,power:power(h,opt),boost:false});
  }else if(h.fired){
   // Do not amplify a confirmed hop with a later isolated depth spike.
   h.boostSteps++;
   const extra=evidence(h.lastBoost??q,p);
   if(h.boostSteps>=2&&extra.advance>=minTravel*.70&&extra.advance>extra.reverse*1.3&&corroborated(h.lastBoost??q,p)){
    s.events.push({hand:i,time:now,power:power(h,opt),boost:true});h.lastBoost=p;h.boostSteps=0;
   }
  }
 }
}
function power(h,opt){return clamp((h.peak*.29+h.drive*1.8)*clamp(opt.gain??1,.2,4),.12,1.8);}
// A stroke supplies horizontal impulse. The vertical arc stays shallow
// even at high velocity; there is no need for large real-world gestures.
const MAX_SPEED=12.5, GRAVITY=11.2, GROUP_MS=60, CHAIN_MS=240;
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
