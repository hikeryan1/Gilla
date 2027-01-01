// Original, deterministic liminal labyrinth. All units are virtual metres.
export const SIDE=25,CELL=4.2,HEIGHT=3.16,WALL=.21,PLAYER_RADIUS=.30;
const N=SIDE*SIDE,HALF=SIDE*CELL/2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const key=(a,b)=>a<b?a+':'+b:b+':'+a;
const length=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function rng(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function shuffle(a,r){for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
export function createBackrooms(seed=45193){
 const random=rng(seed),bounds={minX:-HALF,maxX:HALF,minZ:-HALF,maxZ:HALF,maxClimb:HEIGHT-1.76,ceiling:HEIGHT};
 const index=(x,z)=>z*SIDE+x,center=id=>({x:-HALF+(id%SIDE+.5)*CELL,y:0,z:-HALF+(Math.floor(id/SIDE)+.5)*CELL});
 const cellOf=p=>index(clamp(Math.floor((p.x+HALF)/CELL),0,SIDE-1),clamp(Math.floor((p.z+HALF)/CELL),0,SIDE-1));
 const neighbors=id=>{const i=id%SIDE,j=Math.floor(id/SIDE),a=[];if(i>0)a.push(id-1);if(i<SIDE-1)a.push(id+1);if(j>0)a.push(id-SIDE);if(j<SIDE-1)a.push(id+SIDE);return a;};
 const edges=new Map(),visited=new Set([0]),stack=[0],rooms=[];
 // Maze backbone: every cell belongs to the connected traversable network.
 while(stack.length){const a=stack.at(-1),choices=neighbors(a).filter(b=>!visited.has(b));if(!choices.length){stack.pop();continue;}const b=choices[Math.floor(random()*choices.length)];edges.set(key(a,b),'open');visited.add(b);stack.push(b);}
 // Deliberately carve distinct rooms and hallway runs, not a uniform grid of tiny boxes.
 const carve=(x,z,w,d,kind)=>{rooms.push({x,z,w,d,kind});for(let j=z;j<z+d;j++)for(let i=x;i<x+w;i++){let a=index(i,j);if(i<x+w-1)edges.set(key(a,a+1),'open');if(j<z+d-1)edges.set(key(a,a+SIDE),'open');}};
 carve(2,19,4,4,'arrival');carve(11,12,4,3,'columns');carve(19,3,4,4,'empty');carve(2,3,3,3,'wide');carve(18,17,4,3,'columns');
 carve(7,2,1,9,'hall');carve(13,5,10,1,'hall');carve(9,18,1,6,'hall');carve(2,12,7,1,'hall');
 const extra=[];for(let a=0;a<N;a++)for(const b of neighbors(a))if(b>a&&!edges.has(key(a,b)))extra.push([a,b]);
 shuffle(extra,random);for(let i=0;i<Math.floor(extra.length*.19);i++){const [a,b]=extra[i];edges.set(key(a,b),random()<.53?'arch':'open');}
 // Some of the tree openings become full-height or lintelled portals. Room
 // interiors remain open, and long hallways remain clear.
 const interior=new Set();
 for(const room of rooms)for(let j=room.z;j<room.z+room.d;j++)for(let i=room.x;i<room.x+room.w;i++){const a=index(i,j);if(i<room.x+room.w-1)interior.add(key(a,a+1));if(j<room.z+room.d-1)interior.add(key(a,a+SIDE));}
 for(const [k,t] of edges)if(t==='open'&&!interior.has(k)&&random()<.29)edges.set(k,'arch');
 const walls=[],lintels=[],doors=[],buckets=Array.from({length:N},()=>[]);
 function wall(x,z,w,d,kind='wall'){const b={x,z,w,d,kind,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2};walls.push(b);
  const lo=cellOf({x:b.minX-1.8,z:b.minZ-1.8}),hi=cellOf({x:b.maxX+1.8,z:b.maxZ+1.8});
  for(let j=Math.floor(lo/SIDE);j<=Math.floor(hi/SIDE);j++)for(let i=lo%SIDE;i<=hi%SIDE;i++)buckets[index(i,j)].push(b);
 }
 for(let j=0;j<SIDE;j++)for(let i=0;i<SIDE;i++){
  const a=index(i,j),c=center(a);
  if(i===0)wall(-HALF,c.z,WALL,CELL+WALL);
  if(j===0)wall(c.x,-HALF,CELL+WALL,WALL);
  for(const [b,axis] of [[i<SIDE-1?a+1:-1,'x'],[j<SIDE-1?a+SIDE:-1,'z']]){
   const x=c.x+(axis==='x'?CELL/2:0),z=c.z+(axis==='z'?CELL/2:0),t=b<0?null:edges.get(key(a,b));
   if(!t){wall(x,z,axis==='x'?WALL:CELL+WALL,axis==='x'?CELL+WALL:WALL);continue;}
   if(t==='open')continue;
   const gap=2.25+random()*.38,l=(CELL-gap)/2,offset=(CELL+gap)/4;
   for(const sign of [-1,1])wall(x+(axis==='z'?sign*offset:0),z+(axis==='x'?sign*offset:0),axis==='x'?WALL:l+.055,axis==='x'?l+.055:WALL);
   lintels.push({x,z,w:axis==='x'?WALL:gap+.09,d:axis==='x'?gap+.09:WALL,y:(HEIGHT+2.36)/2,h:HEIGHT-2.36});doors.push({a,b,x,z,gap,axis});
  }
 }
 // Columns near intersections in two open galleries; not at cell centers.
 for(const r of rooms.filter(r=>r.kind==='columns'))for(let j=1;j<r.d;j++)for(let i=1;i<r.w;i+=2)
  wall(-HALF+(r.x+i)*CELL,-HALF+(r.z+j)*CELL,.57,.57,'column');
 const spawnCell=index(3,21),spawn=center(spawnCell),adjacent=id=>neighbors(id).filter(b=>edges.has(key(id,b)));
 function clear(p,r=PLAYER_RADIUS){if(p.x<-HALF+r||p.x>HALF-r||p.z<-HALF+r||p.z>HALF-r)return false;
  for(const b of buckets[cellOf(p)]){const dx=p.x-clamp(p.x,b.minX,b.maxX),dz=p.z-clamp(p.z,b.minZ,b.maxZ);if(dx*dx+dz*dz<(r+.001)**2)return false;}return true;}
 function resolve(old,wanted,r=PLAYER_RADIUS){let p={...old},dx=wanted.x-old.x,dz=wanted.z-old.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.085));for(let i=0;i<n;i++){
  if(clear({x:p.x+dx/n,z:p.z},r))p.x+=dx/n;if(clear({x:p.x,z:p.z+dz/n},r))p.z+=dz/n;
  }p.y=clamp(wanted.y??p.y??0,0,bounds.maxClimb);return p;}
 function clipHand(a,b,r=.077){const d=length(a,b),n=Math.max(1,Math.ceil(d/.045));let p={...a,y:clamp(b.y,.045,HEIGHT-.07)};for(let i=1;i<=n;i++){const t=i/n,q={x:a.x+(b.x-a.x)*t,y:p.y,z:a.z+(b.z-a.z)*t};if(!clear(q,r))break;p=q;}return p;}
 function line(a,b,r=.035){const n=Math.max(1,Math.ceil(length(a,b)/.09));for(let i=0;i<=n;i++){let f=i/n;if(!clear({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f},r))return false;}return true;}
 function grip(pos,side,yaw,reach=1.445){
  if(pos.y>=bounds.maxClimb-.006)return null;
  const sign=side==='left'?-1:1,c=Math.cos(yaw),s=Math.sin(yaw),f={x:-s,z:-c},sh={x:pos.x+c*sign*.31+s*.06,y:pos.y+1.13,z:pos.z-s*sign*.31+c*.06};
  let best=null,score=Infinity;
  for(const b of buckets[cellOf(pos)])for(const [axis,value,n,other,lo,hi] of [
   ['x',b.minX-.06,{x:-1,y:0,z:0},'z',b.minZ,b.maxZ],['x',b.maxX+.06,{x:1,y:0,z:0},'z',b.minZ,b.maxZ],
   ['z',b.minZ-.06,{x:0,y:0,z:-1},'x',b.minX,b.maxX],['z',b.maxZ+.06,{x:0,y:0,z:1},'x',b.minX,b.maxX]]){
   const facing=-(f.x*n.x+f.z*n.z),gap=(sh[axis]-value)*n[axis];if(facing<.28||gap<0||gap>1.20)continue;
   const p={x:sh.x+f.x*.16,y:Math.min(HEIGHT-.19,sh.y+.60),z:sh.z+f.z*.16};p[axis]=value;p[other]=clamp(p[other],lo+.06,hi-.06);
   const localX=(p.x-pos.x)*c-(p.z-pos.z)*s;if(sign*localX<.095||Math.hypot(p.x-sh.x,p.y-sh.y,p.z-sh.z)>reach-.035||!line(pos,p,.025))continue;
   const cost=gap+(1-facing)*.36;if(cost<score){best={point:p,normal:n,type:'wall',climb:true};score=cost;}
  }
  return best;
 }
 const fixtures=Array.from({length:N},(_,i)=>{const p=center(i),dim=random()<.035;return {...p,dim,axis:random()<.65?'z':'x'};});
 // Place props in the arrival gallery and a few distant rooms, not in narrow passages.
 const spots=[spawn,...rooms.filter(r=>r.kind!=='hall'&&r.kind!=='arrival').map(r=>center(index(r.x+1,r.z+1)))];
 const environment={resolve,resolveHand:clipHand,surface:()=> 'floor',wallContact:()=>null,maxClimb:bounds.maxClimb,climbBounds:bounds,climbTarget:grip};
 return {seed,count:N,side:SIDE,cell:CELL,height:HEIGHT,bounds,spawn,spawnYaw:0,spawnCell,center,cellOf,adjacent,walls,lintels,doors,rooms,fixtures,spots,clear,resolve,clipHand,line,grip,environment};
}
