// Original motion lab: an open-air palm stroke propels a short virtual arc.
// Hand recognition does not depend on arm height or rendered hand contact.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const hand=()=>({samples:{hand:null,pose:null},source:null,space:null,last:null,drive:0,peak:0,fired:false,quiet:0,arrival:-Infinity});
export function createHop(){return {hands:[hand(),hand()],stamps:{hand:-Infinity,pose:-Infinity},count:0,height:0,vy:0,vx:0,vz:0,speed:0,active:false,launchTime:-Infinity,launchPower:0,launchHands:0,lastObservation:-Infinity,pending:null,events:[]};}
export function resetHop(s){const count=s.count;Object.assign(s,createHop(),{count});}
export function stopHop(s){s.vx=s.vz=s.speed=0;s.pending=null;s.events=[];for(const h of s.hands){h.drive=0;h.peak=0;h.fired=false;h.quiet=0;h.last=null;h.source=null;}}
// Same calibrated, uncorrected arm data that the visual rig receives.
export function hopSample(p,spatial=null){
 if(!p||!Number.isFinite(p.x+p.height+p.depth))return null;
 const d=spatial?.delta;
 return d&&Number.isFinite(d.x+d.y+d.z)?{...d,space:'spatial',blocked:p.blocked,open:p.open,quality:spatial.quality}:{x:p.x*.70,y:p.height*.66,z:p.depth*.82,space:p.space||'image',blocked:p.blocked,open:p.open,quality:p.calibrated?'camera':'estimated'};
}
const fresh=(p,now,ms)=>p&&now-p.arrival<=ms&&now-p.stamp<=300;
function clearStroke(h){h.drive=0;h.peak=0;h.fired=false;h.quiet=0;}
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
  const recovery=opposite>Math.max(.017,effort*1.15);
  const purposeful=effort>dead&&effort>Math.abs(dx)*.58&&effort>opposite*1.15;
  if(recovery){clearStroke(h);continue;}
  if(!purposeful){h.quiet+=dt;h.drive=Math.max(0,h.drive-dt*.095);if(h.quiet>.17)clearStroke(h);continue;}
  h.quiet=0;h.drive+=Math.max(0,effort-dead*.65);
  const speed=Math.min(4,effort/dt);h.peak=Math.max(h.peak,speed);
  if(!h.fired&&h.drive>=.018&&h.peak>=.16){
   h.fired=true;s.events.push({hand:i,time:now,power:power(h,opt),boost:false});
  }else if(h.fired&&effort>.012)s.events.push({hand:i,time:now,power:power(h,opt),boost:true});
 }
}
function power(h,opt){return clamp((h.peak*.29+h.drive*1.8)*clamp(opt.gain??1,.2,4),.12,1.8);}
function launch(s,e,yaw,now){
 s.active=true;s.count++;s.launchTime=now;s.launchHands=1<<e.hand;s.launchPower=e.power;
 const speed=1.05+3.8*e.power;
 s.vx=-Math.sin(yaw)*speed;s.vz=-Math.cos(yaw)*speed;
 s.vy=1.02+.64*e.power;s.height=0;s.speed=speed;
}
function enhance(s,e){
 const p=Math.min(1.8,e.power+(s.launchHands!==(1<<e.hand) ? .13 : 0));
 s.launchHands|=1<<e.hand;
 if(p<=s.launchPower)return;
 const ratio=(1.05+3.8*p)/(1.05+3.8*s.launchPower);
 s.vx*=ratio;s.vz*=ratio;s.launchPower=p;
}
export function manualHop(s,now,power=.55){s.events.push({hand:2,time:now,power:clamp(power,.12,1.8),boost:false,manual:true});s.lastObservation=now;}
export function stepHop(s,now,dt,yaw,enabled=true){
 if(!enabled){resetHop(s);return {x:0,z:0,height:0,speed:0};}
 if(now-s.lastObservation>330){s.vx=s.vz=0;s.pending=null;}
 for(const e of s.events.splice(0)){
  if(now-e.time>150)continue;
  if(!s.active&&!e.boost)launch(s,e,yaw,now);
  else if(s.active&&(e.boost&&!!(s.launchHands&(1<<e.hand))||!e.boost&&now-s.launchTime<110))enhance(s,e);
  else if(s.active&&!e.boost&&s.vy<.15)s.pending=e;
 }
 let x=0,z=0;
 const n=Math.max(1,Math.ceil(clamp(dt,0,.075)*120)),step=clamp(dt,0,.075)/n;
 for(let i=0;i<n;i++){
  if(!s.active&&s.pending){const e=s.pending;s.pending=null;if(now-e.time<=130)launch(s,e,yaw,now);}
  if(!s.active)continue;
  // Integrate the landed fraction instead of moving one extra whole frame.
  const g=11.8,land=(s.vy+Math.sqrt(s.vy*s.vy+2*g*Math.max(0,s.height)))/g;
  const t=Math.min(step,land);
  x+=s.vx*t;z+=s.vz*t;s.height+=s.vy*t-.5*g*t*t;s.vy-=g*t;
  if(land<=step+1e-7){s.active=false;s.height=s.vy=s.vx=s.vz=0;}
 }
 s.speed=Math.hypot(s.vx,s.vz);
 return {x,z,height:Math.max(0,s.height),speed:s.speed};
}
export function hopLabel(s,now){return s.active?'Hop · '+s.speed.toFixed(1)+' m/s':now-s.lastObservation<250?'Ready · '+s.count+' pushes':'Waiting for hands';}
