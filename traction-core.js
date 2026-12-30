// Original grounded virtual-palm traction. A comfortable low palm is
// projected onto the virtual floor. While it moves back, its tangential
// velocity is opposed by avatar motion. No impulses, queued travel, jumps,
// or real-world floor contact. Rendering and camera inference are independent.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const good=p=>p&&Number.isFinite(p.x+p.y+p.z+p.height);
const zero=()=>({x:0,z:0});
const hand=()=>({sources:{hand:null,pose:null},applied:-Infinity,source:null,active:false,ready:false,contact:0,lastDrive:-Infinity,arrival:-Infinity,interval:45,vx:0,vz:0,evidence:0});
export function createTraction(){return {hands:[hand(),hand()],stamps:{hand:-Infinity,pose:-Infinity},velocity:zero(),speed:0,count:0,serial:0,readyMask:0,mask:0,lastObservation:-Infinity};}
export function resetTraction(s){const count=s.count,serial=s.serial;Object.assign(s,createTraction(),{count,serial});}
export function releaseTraction(s,i){
 const h=s.hands[i];h.active=false;h.vx=h.vz=h.evidence=0;h.lastDrive=-Infinity;
}
export function stopTraction(s){
 for(let i=0;i<2;i++)releaseTraction(s,i);
 s.velocity=zero();s.speed=0;s.mask=0;
}
const unavailable=(p,o,i)=>!!(p?.blocked||o.blocked?.[i]||o.steer===i||o.candidate===i);
const recent=(p,now,ms)=>p&&now-p.arrival<=ms&&now-p.stamp<340;
const LOW=.095;
function select(h,now){
 const a=h.sources.hand,b=h.sources.pose;
 if(recent(a,now,120))return a;
 if(recent(b,now,180))return b;
 if(recent(a,now,195))return a;
 return null;
}
// Convert the existing normalized movement observations into the actual
// body-relative virtual wrist space where available. Do not switch spaces
// inside a velocity measurement. Height is a contact-zone cue only.
export function tractionSample(p,spatial=null){
 if(!p||!Number.isFinite(p.x+p.height+p.depth))return null;
 const d=spatial?.delta;
 if(d&&Number.isFinite(d.x+d.y+d.z)){
  return {x:d.x,y:d.y,z:d.z,height:p.height,space:'spatial',quality:spatial.quality,blocked:p.blocked,horizontal:p.horizontal,calibrated:p.calibrated};
 }
 return {x:p.x*.70,y:p.height*.66,z:p.depth*.82,height:p.height,space:p.space||'camera',quality:p.calibrated?'camera':'estimated',blocked:p.blocked,horizontal:p.horizontal,calibrated:p.calibrated};
}
function observe(h,source,p,stamp,now){
 const old=h.sources[source];
 if(!good(p)){h.sources[source]=null;return;}
 const dt=old?(stamp-old.stamp)/1000:0;
 let velocity=null,filtered={x:p.x,y:p.y,z:p.z};
 if(old&&p.space===old.space&&dt>=.007&&dt<=.255){
  const rx=p.x-old.x,ry=p.y-old.y,rz=p.z-old.z,change=Math.hypot(rx,ry,rz);
  const discontinuity=change>.70||Math.abs(rz)>.53;
  if(!discontinuity){
   // More filtering near rest; follow deliberate fast movement quickly.
   // A new stationary/reversing observation stops drive immediately rather
   // than converting the filter's settling tail into phantom travel.
   const rate=clamp(13+Math.max(0,change/dt-.16)*34,13,86),f=1-Math.exp(-dt*rate);
   const q=old.filtered;
   filtered={x:q.x+(p.x-q.x)*f,y:q.y+(p.y-q.y)*f,z:q.z+(p.z-q.z)*f};
   const dz=rz<=.002?Math.min(0,rz):Math.max(0,Math.min(rz,filtered.z-q.z));
   velocity={dx:rx,dy:ry,dz,rawZ:rz,dt,low:old.height<.15,oldBlocked:!!old.blocked};
  }
 }
 h.sources[source]={...p,source,stamp,arrival:now,velocity,filtered,interval:dt>0?clamp(dt*1000,16,200):45};
}
export function updateTraction(s,source,pair,stamp,now=stamp,options={}){
 if(!['hand','pose'].includes(source)||!Number.isFinite(stamp)||stamp<=s.stamps[source]||now-stamp>300)return;
 s.stamps[source]=stamp;
 if(options.move===false){resetTraction(s);return;}
 for(let i=0;i<2;i++)observe(s.hands[i],source,pair?.[i],stamp,now);
 s.readyMask=0;
 for(let i=0;i<2;i++){
  const h=s.hands[i],p=select(h,now);
  if(p)s.lastObservation=Math.max(s.lastObservation,p.arrival);
  if(!p||unavailable(p,options,i)||p.height>LOW||p.space==='spatial'&&p.z>.18){
   h.ready=false;releaseTraction(s,i);continue;
  }
  h.ready=true;s.readyMask|=1<<i;s.lastObservation=Math.max(s.lastObservation,p.arrival);
  const sourceChanged=h.source!==p.source;
  if(sourceChanged){releaseTraction(s,i);h.source=p.source;}
  if(p.stamp<=h.applied)continue;
  h.applied=p.stamp;h.arrival=p.arrival;h.interval=p.interval;
  const d=p.velocity;
  if(!d||!d.low||d.oldBlocked){releaseTraction(s,i);continue;}
  const {dx,dy,dz,rawZ,dt}=d;
  // Lifting, forward recovery, sideways claps, and camera-only rotation
  // break virtual traction. Down-only movement does not propel the avatar.
  const rising=dy>.012&&dy/dt>.21;
  const side=Math.abs(dx);
  const jitter=p.quality==='estimated'?.008:p.quality==='camera'?.006:.0045;
  const back=Math.max(0,dz-Math.max(jitter,dt*.045));
  const sideways=side>Math.max(.026,Math.abs(dz)*1.55);
  if(rising||dz<-.008||sideways){releaseTraction(s,i);continue;}
  if(back===0){
   h.vx=h.vz=0;h.evidence=Math.max(0,h.evidence-.008);
   if(now-h.lastDrive>95)releaseTraction(s,i);
   continue;
  }
  // A confident first motion acts immediately; only very small noisy
  // displacement needs another consistent observation.
  h.evidence+=back;
  if(!h.active&&h.evidence<.012&&rawZ<.026){h.vx=h.vz=0;continue;}
  if(!h.active){h.active=true;h.contact=++s.serial;s.count++;}
  h.lastDrive=now;
  const speed=clamp(back/dt,0,5.4);
  h.vz=-speed;
  h.vx=clamp(-dx/dt*.42,-speed*.42,speed*.42);
 }
}
// Contact velocity is held for approximately one capture interval, then
// decays. Rendering runs in bounded substeps regardless of the AI frame rate.
function freshness(h,now){
 if(!h.active)return 0;
 const age=Math.max(0,now-h.arrival),hold=clamp(h.interval*1.08,28,125);
 if(age>hold+85||age>215)return 0;
 return clamp(1-Math.max(0,age-hold)/85,0,1);
}
export function tractionMask(s,now){return s.hands.reduce((m,h,i)=>m|(freshness(h,now)>.08?1<<i:0),0);}
export function consumeTraction(s,now,dt,gain=1.8,enabled=true){
 const d=clamp(dt,0,.075);
 if(!enabled||now-s.lastObservation>270){stopTraction(s);return zero();}
 const maxSpeed=6.2,scale=clamp(gain,.2,4)*1.65;
 const displacement=zero();
 const n=Math.max(1,Math.ceil(d*120)),step=d/n;
 for(let k=0;k<n;k++){
  const time=now-(n-1-k)*step*1000;
  let x=0,z=0,contributors=0;
  for(const h of s.hands){
   const f=freshness(h,time);
   if(f<=0){if(h.active)releaseTraction(s,s.hands.indexOf(h));continue;}
   if(Math.hypot(h.vx,h.vz)*f>.03){x+=h.vx*f;z+=h.vz*f;contributors++;}
  }
  // Two contacts reinforce motion without arbitrarily doubling velocity.
  const factor=contributors===2?.76:1;x*=scale*factor;z*=scale*factor;
  const length=Math.hypot(x,z),cap=length>maxSpeed?maxSpeed/length:1;x*=cap;z*=cap;
  const current=Math.hypot(s.velocity.x,s.velocity.z);
  const response=length>current?48:64;
  const alpha=1-Math.exp(-step*response);
  s.velocity.x+=(x-s.velocity.x)*alpha;s.velocity.z+=(z-s.velocity.z)*alpha;
  if(Math.hypot(s.velocity.x,s.velocity.z)<.018&&length<.018)s.velocity=zero();
  displacement.x+=s.velocity.x*step;displacement.z+=s.velocity.z*step;
 }
 s.speed=Math.hypot(s.velocity.x,s.velocity.z);s.mask=tractionMask(s,now);
 return displacement;
}
export function tractionLabel(s,now){
 const mask=tractionMask(s,now);
 if(s.speed>.08||mask)return (mask===3?'Both palms':mask===1?'L palm':mask===2?'R palm':'Braking')+' · '+s.speed.toFixed(1)+' m/s';
 if(now-s.lastObservation>280)return 'Show hands and shoulders';
 return s.readyMask?'Low palms ready · push back':'Lower relaxed palms';
}
