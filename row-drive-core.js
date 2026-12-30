// One or two open, horizontal palms. Input is relative to the body;
// virtual momentum is bounded, and stationary or lost tracking earns nothing.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const norm=p=>Math.hypot(p.x,p.y,p.z);
export function horizontalPalm(image,world,aspect=4/3,was=false){
 const points=world?.length===21&&world.every(p=>Number.isFinite(p.x+p.y+p.z))?world:image?.map(p=>({x:p.x*aspect,y:p.y,z:p.z*aspect}));
 if(points?.length!==21||!points.every(p=>Number.isFinite(p.x+p.y+p.z)))return false;
 const n=cross(sub(points[5],points[17]),sub(points[9],points[0])),d=norm(n);
 return d>1e-7&&Math.abs(n.y)/d>(was?.49:.59);
}
// Independent left/right strokes. Small deliberate gestures are amplified
// in software; the camera estimates displacement and speed, not force.
const slot=()=>({last:null,seen:-Infinity,origin:null,active:false,armed:true,lastGood:-Infinity});
export const ROW_MAX_SPEED=10;
export function createRowDrive(){return {hands:[slot(),slot()],lastSide:null,lastStamp:-Infinity,lastStroke:-Infinity,speed:0,targetSpeed:0,count:0,ready:false,activeMask:0};}
export function resetRowDrive(s){const count=s.count;Object.assign(s,createRowDrive());s.count=count;}
const valid=p=>p?.open&&p.horizontal&&!p.blocked&&Number.isFinite(p.x+p.y+p.depth);
export function updateRowDrive(s,pair,stamp,now=stamp,gain=2.5){
 if(!Number.isFinite(stamp)||stamp<=s.lastStamp)return;
 if(now-stamp>300){resetRowDrive(s);return;}
 const dt=(stamp-s.lastStamp)/1000;s.lastStamp=stamp;
 const candidates=[];s.ready=false;s.activeMask=0;
 for(let i=0;i<2;i++){
  const p=pair?.[i],h=s.hands[i];
  if(!valid(p)){s.hands[i]=slot();continue;}
  s.ready=true;h.seen=now;
  const last=h.last;h.last={...p};
  if(!last||dt<.006||dt>.25||p.space!==last.space){h.origin=p.depth;h.active=false;h.armed=true;continue;}
  const dz=p.depth-last.depth,dx=p.x-last.x,dy=p.y-last.y;
  if(Math.abs(dz)>.40||Math.hypot(dx,dy)>.55){h.origin=p.depth;h.active=false;h.armed=false;continue;}
  // Return forward to rearm. Neither moving forward nor holding still earns energy.
  if(dz<-.006){h.origin=p.depth;h.active=false;h.armed=true;continue;}
  if(!h.active)h.origin=Math.min(h.origin??p.depth,p.depth);
  const travel=p.depth-(h.origin??p.depth);
  const velocity=Math.max(0,dz)/dt;
  const directed=dz>.0025&&velocity>.115&&dz>Math.hypot(dx,dy)*.23;
  if(!directed){
   if(now-h.lastGood>115){if(h.active)h.armed=false;h.active=false;h.origin=p.depth;}
   continue;
  }
  // A confident first sample is enough to begin moving. Slow gestures can
  // accumulate over a couple of samples rather than needing a large stroke.
  if(h.armed&&(h.active||travel>.017)){
   const onset=!h.active;if(onset){h.active=true;s.count++;}
   h.lastGood=now;s.activeMask|=1<<i;
   // Charge once for distance, including the small onset dead zone.
   candidates.push({i,distance:Math.min(onset?travel:dz,.12),velocity});
  }
 }
 if(!candidates.length)return;
 s.lastSide=candidates.length===2?'both':candidates[0].i;s.lastStroke=now;
 const g=clamp(gain,.5,4);
 let impulse=0;
 for(const c of candidates){
  // Rate-based acceleration makes a brisk, short gesture feel stronger
  // than an equally long slow one, without ever requiring forceful movement.
  const rate=clamp(c.velocity/.72,.35,1.7);
  impulse+=c.distance*10*g*(.68+.55*rate);
 }
 s.targetSpeed=clamp(s.targetSpeed+impulse,0,ROW_MAX_SPEED);
}
export function consumeRowDrive(s,now,dt){
 const d=clamp(dt,0,.075);
 if(now-s.lastStamp>420||now-s.lastStroke>1100){s.speed=s.targetSpeed=0;return 0;}
 const stale=now-s.lastStamp>245||!s.ready;
 s.targetSpeed*=Math.exp(-d*(stale?12:2.9));
 // Attack quickly, release continuously on render frames between camera
 // samples. No stair-step speed even if the tracking rate varies.
 const previous=s.speed,rate=stale?21:s.targetSpeed>previous?48:19;
 s.speed=clamp(s.targetSpeed+(previous-s.targetSpeed)*Math.exp(-d*rate),0,ROW_MAX_SPEED);
 if(s.speed<.015&&s.targetSpeed<.015)s.speed=s.targetSpeed=0;
 return (previous+s.speed)*.5*d;
}
export function rowDriveLabel(s,now){
 if(now-s.lastStamp>270||!s.ready)return 'Open palms facing the floor';
 if(s.targetSpeed>.18||s.speed>.18)return (s.lastSide==='both'?'Both hands':s.lastSide===0?'Left hand':'Right hand')+' · '+Math.round(s.speed*10)/10+' speed';
 return 'One or both palms ready';
}
export function createWallPush(){return {lastStamp:-Infinity,lastPush:-Infinity};}
export function virtualWallPush(s,contacts,velocity,stamp,now,gain=2.5){
 if(stamp<=s.lastStamp||now-stamp>220)return null;s.lastStamp=stamp;
 if(now-s.lastPush<330)return null;
 const hit=contacts.find(c=>!c.box.ref&&c.box.max.y-c.box.min.y>1.9&&Math.abs(c.normal.y)<.15&&c.into>.002&&-(velocity.x*c.normal.x+velocity.z*c.normal.z)>.24);
 if(!hit)return null;
 const n=hit.normal,speed=clamp(-(velocity.x*n.x+velocity.z*n.z)*3.4*clamp(gain,.5,4),2.5,6.5);
 s.lastPush=now;return {x:n.x*speed,z:n.z*speed,lift:clamp(speed*.43,1.1,2.8)};
}

// A nearby tall virtual surface can be a grip, including corridor partitions.
export function virtualWallHolds(p,boxes){
 const out=[];
 for(let i=0;i<boxes.length;i++){
  const b=boxes[i];if(b.ref||b.max.y-b.min.y<1.9||p.y<b.min.y+.13||p.y>b.max.y-.13)continue;
  for(const a of ['x','z']){
   const other=a==='x'?'z':'x';
   if(p[other]<b.min[other]-.12||p[other]>b.max[other]+.12)continue;
   for(const face of ['min','max']){
    const value=b[face][a],gap=Math.abs(p[a]-value);
    if(gap>.17)continue;
    const q={x:p.x,y:p.y,z:p.z,id:'surface:'+i+':'+a+':'+face};
    q[a]=value+(face==='min'?-.075:.075);out.push(q);
   }
  }
 }
 return out;
}
