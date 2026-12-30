// One open, horizontal palm at a time. Input is relative to the body;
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
const slot=()=>({last:null,seen:-Infinity,origin:null,active:false,armed:true,lastGood:-Infinity});
export function createRowDrive(){return {hands:[slot(),slot()],owner:null,lastSide:null,lastStamp:-Infinity,lastStroke:-Infinity,speed:0,count:0,ready:false,blocked:false};}
export function resetRowDrive(s){const count=s.count;Object.assign(s,createRowDrive());s.count=count;}
const valid=p=>p?.open&&p.horizontal&&!p.blocked&&Number.isFinite(p.x+p.y+p.depth);
export function updateRowDrive(s,pair,stamp,now=stamp,gain=2.5){
 if(!Number.isFinite(stamp)||stamp<=s.lastStamp)return;
 if(now-stamp>300){resetRowDrive(s);return;}
 const dt=(stamp-s.lastStamp)/1000;s.lastStamp=stamp;
 const candidates=[];s.ready=false;
 for(let i=0;i<2;i++){
  const p=pair?.[i],h=s.hands[i];
  if(!valid(p)){s.hands[i]=slot();if(s.owner===i)s.owner=null;continue;}
  s.ready=true;h.seen=now;
  const last=h.last;h.last={...p};
  if(!last||dt<.008||dt>.25||p.space!==last.space){h.origin=p.depth;h.active=false;h.armed=true;if(s.owner===i)s.owner=null;continue;}
  const dz=p.depth-last.depth,dx=p.x-last.x,dy=p.y-last.y;
  if(Math.abs(dz)>.48||Math.hypot(dx,dy)>.55){h.origin=p.depth;h.active=false;h.armed=false;if(s.owner===i)s.owner=null;continue;}
  // The forward recovery phase rearms the next backward stroke.
  if(dz<-.008){h.origin=p.depth;h.active=false;h.armed=true;if(s.owner===i)s.owner=null;continue;}
  if(!h.active){h.origin=Math.min(h.origin??p.depth,p.depth);}
  const travel=p.depth-(h.origin??p.depth);
  const directed=dz>.006&&dz>Math.hypot(dx,dy)*.19;
  if(!directed){if(now-h.lastGood>130){if(h.active)h.armed=false;h.active=false;h.origin=p.depth;if(s.owner===i)s.owner=null;}continue;}
  if(h.armed&&(h.active||travel>.042)){candidates.push({i,h,dz,travel});h.lastGood=now;}
 }
 // Both palms sweeping backwards together are not a rowing stroke.
 if(candidates.length>1){s.blocked=true;s.owner=null;s.speed=0;for(const c of candidates){c.h.active=false;c.h.armed=false;c.h.origin=c.h.last.depth;}return;}
 s.blocked=false;
 const c=candidates[0];if(!c)return;
 if(s.owner!==null&&s.owner!==c.i){
  // A stationary previous hand must not delay the next alternating stroke.
  const prior=s.hands[s.owner];
  if(now-prior.lastGood<55)return;
  prior.active=false;prior.armed=false;s.owner=null;
 }
 const {i,h,dz,travel}=c;
 if(!h.active){
  // Prefer alternating hands; allow one hand if the other is unavailable.
  if(s.lastSide===i&&now-s.lastStroke<650&&now-s.hands[1-i].seen<250){h.armed=false;return;}
  h.active=true;s.owner=i;s.count++;
  s.speed=clamp(s.speed+Math.min(travel,.13)*16*clamp(gain,.5,4),0,9);
 }
 s.lastSide=i;s.lastStroke=now;
 // Integrate measured displacement, not the number of camera/render packets.
 s.speed=clamp(s.speed+Math.min(dz,.085)*12*clamp(gain,.5,4),0,9);
}
export function consumeRowDrive(s,now,dt){
 if(now-s.lastStamp>270||now-s.lastStroke>650){s.speed=0;return 0;}
 const d=clamp(dt,0,.075),decay=Math.exp(-d*4.5),distance=s.speed*(1-decay)/4.5;
 s.speed*=decay;return distance;
}
export function rowDriveLabel(s,now){
 if(now-s.lastStamp>270||!s.ready)return 'Open palms facing the floor';
 if(s.blocked)return 'Alternate one hand at a time';
 if(s.speed>.18)return (s.lastSide===0?'Left':'Right')+' stroke · '+s.count;
 return 'Ready · '+s.count;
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
