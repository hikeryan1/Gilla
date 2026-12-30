// Game-only wall holds. A tracked fist anchors an avatar hand; a small
// downward change in the tracked wrist earns a bounded virtual lift.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const hand=()=>({anchor:null,stamp:-Infinity,seen:-Infinity,startY:0,peak:0,pending:0,awaitOpen:false});
export function createClimb(){return {hands:[hand(),hand()]};}
export function resetClimb(s){s.hands=[hand(),hand()];}
export function climbAnchor(s,i,now){const h=s.hands[i];return now-h.seen<=260?h.anchor:null;}
export function climbing(s,now){return s.hands.some((_,i)=>climbAnchor(s,i,now));}
export function releaseClimb(s,i,requireOpen=false){s.hands[i]={...hand(),awaitOpen:requireOpen};}
export function updateClimb(s,i,p,holds,now){
 let h=s.hands[i];
 if(!p?.fresh||p.held||!p.closed||!Number.isFinite(p.localY+p.stamp)||now-p.stamp>350){releaseClimb(s,i,!!p?.closed);return false;}
 if(h.awaitOpen)return false;
 if(h.anchor&&now-h.seen>260){releaseClimb(s,i,true);return false;}
 if(p.stamp<=h.stamp)return false;
 h.stamp=p.stamp;h.seen=now;
 if(!h.anchor){
  const available=holds.filter(v=>!s.hands.some((other,j)=>j!==i&&other.anchor?.id===v.id&&now-other.seen<=260));
  let best=null,d=.23;
  for(const point of available){const gap=dist(p.world,point);if(gap<d){best=point;d=gap;}}
  if(!best)return false;
  h.anchor=best;h.startY=p.localY;h.peak=0;h.pending=0;return true;
 }
 // No second lift from holding a fist stationary or returning it upward.
 const pull=clamp(h.startY-p.localY-.025,0,.29);
 if(pull>h.peak+.009){h.pending=Math.min(.82,h.pending+(pull-h.peak)*3);h.peak=pull;}
 return false;
}
export function consumeClimb(s,now,dt,maxRise=Infinity){
 let total=0;
 for(let i=0;i<2;i++){
  const h=s.hands[i];if(!climbAnchor(s,i,now)){if(h.anchor)releaseClimb(s,i,true);continue;}
  const d=Math.min(h.pending,Math.max(0,dt)*3.8,Math.max(0,maxRise-total));h.pending-=d;total+=d;
 }
 return Math.min(total,Math.max(0,maxRise));
}

// Also allow grip on the ordinary room's four inside wall faces. The
// virtual contact is projected from the already-collided avatar wrist,
// rather than from a real-world surface.
export function roomWallHolds(p,edge=14.86){
 if(!p||!Number.isFinite(p.x+p.y+p.z)||p.y<.28||p.y>4.65)return [];
 const out=[];
 for(const axis of ['x','z'])for(const sign of [-1,1]){
  if(Math.abs(p[axis]-sign*edge)>.22)continue;
  const cross=axis==='x'?'z':'x';
  const a={x:p.x,y:p.y,z:p.z};a[axis]=sign*edge;a[cross]=clamp(a[cross],-edge,edge);
  a.id='wall:'+axis+':'+sign+':'+Math.round(a[cross]*5)+':'+Math.round(a.y*5);out.push(a);
 }
 return out;
}
