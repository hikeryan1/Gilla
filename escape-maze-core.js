// Original procedural yellow-room labyrinth; no existing game level assets.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const PLAYER_RADIUS=.27, BOT_RADIUS=.25, HUNTER_RADIUS=.56;
export const CELL=3.2,SIDE=9, WALL=.20, NORMAL_GAP=1.78, SMALL_GAP=.82;
const key=(a,b)=>a<b?a+'-'+b:b+'-'+a;
function rng(seed){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
const shuffle=(a,r)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
export function createMaze(seed=77128){
 const random=rng(seed),size=SIDE*CELL,half=size/2,count=SIDE*SIDE,bounds={minX:-half,maxX:half,minZ:-half,maxZ:half};
 const neighbors=id=>{const x=id%SIDE,z=Math.floor(id/SIDE),a=[];if(x>0)a.push(id-1);if(x<SIDE-1)a.push(id+1);if(z>0)a.push(id-SIDE);if(z<SIDE-1)a.push(id+SIDE);return a;};
 const center=id=>({x:-half+(id%SIDE+.5)*CELL,y:0,z:-half+(Math.floor(id/SIDE)+.5)*CELL});
 const cellOf=p=>clamp(Math.floor((p.z+half)/CELL),0,SIDE-1)*SIDE+clamp(Math.floor((p.x+half)/CELL),0,SIDE-1);
 const edges=new Map(),visited=new Set([0]),stack=[0];
 while(stack.length){const a=stack.at(-1),options=neighbors(a).filter(b=>!visited.has(b));if(!options.length){stack.pop();continue;}const b=options[Math.floor(random()*options.length)];edges.set(key(a,b),'wide');visited.add(b);stack.push(b);}
 const extras=[];for(let a=0;a<count;a++)for(const b of neighbors(a))if(b>a&&!edges.has(key(a,b)))extras.push([a,b]);
 shuffle(extras,random);for(const [i,[a,b]] of extras.entries())if(i<15)edges.set(key(a,b),'wide');else if(i<34)edges.set(key(a,b),'narrow');
 const walls=[],doors=[],buckets=Array.from({length:count},()=>[]);
 function wall(x,z,w,d){const b={x,z,w,d,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2};walls.push(b);
  const lo=cellOf({x:b.minX-.8,z:b.minZ-.8}),hi=cellOf({x:b.maxX+.8,z:b.maxZ+.8});
  for(let j=Math.floor(lo/SIDE);j<=Math.floor(hi/SIDE);j++)for(let i=lo%SIDE;i<=hi%SIDE;i++)buckets[j*SIDE+i].push(b);
 }
 for(let j=0;j<SIDE;j++)for(let i=0;i<SIDE;i++){
  const a=j*SIDE+i,c=center(a);
  if(i===0)wall(-half,c.z,WALL,CELL+WALL);
  if(j===0)wall(c.x,-half,CELL+WALL,WALL);
  for(const [b,axis] of [[i<SIDE-1?a+1:-1,'x'],[j<SIDE-1?a+SIDE:-1,'z']]){
   const x=c.x+(axis==='x'?CELL/2:0),z=c.z+(axis==='z'?CELL/2:0),type=b<0?null:edges.get(key(a,b));
   if(!type){wall(x,z,axis==='x'?WALL:CELL+WALL,axis==='x'?CELL+WALL:WALL);continue;}
   const gap=type==='wide'?NORMAL_GAP:SMALL_GAP,l=(CELL-gap)/2,offset=(CELL+gap)/4;
   for(const sign of [-1,1])wall(x+(axis==='z'?sign*offset:0),z+(axis==='x'?sign*offset:0),axis==='x'?WALL:l+.06,axis==='x'?l+.06:WALL);
   doors.push({a,b,x,z,axis,type,gap:gap-.06});
  }
 }
 const adjacent=(id,radius=PLAYER_RADIUS)=>neighbors(id).filter(b=>{const t=edges.get(key(id,b));return t==='wide'||t==='narrow'&&radius*2<SMALL_GAP-.07;});
 const spawnCell=(SIDE-2)*SIDE+1;
 function distances(start,radius=PLAYER_RADIUS){
  const out=Array(count).fill(Infinity),q=[start];out[start]=0;
  for(let i=0;i<q.length;i++)for(const n of adjacent(q[i],radius))if(out[n]===Infinity){out[n]=out[q[i]]+1;q.push(n);}
  return out;
 }
 const normalDistances=distances(spawnCell,HUNTER_RADIUS);
 const hunterCandidates=normalDistances.map((d,i)=>({d,i})).filter(v=>v.d>=8&&v.d<=11);
 const hunterCell=hunterCandidates.length?hunterCandidates[Math.floor(random()*hunterCandidates.length)].i:normalDistances.indexOf(Math.max(...normalDistances));
 function path(start,end,radius=PLAYER_RADIUS){
  if(start===end)return [start];const q=[start],prev=Array(count).fill(-1);prev[start]=start;
  for(let i=0;i<q.length;i++){const a=q[i];for(const n of adjacent(a,radius))if(prev[n]===-1){prev[n]=a;q.push(n);if(n===end){const out=[n];while(out[0]!==start)out.unshift(prev[out[0]]);return out;}}}
  return [start];
 }
 function clear(p,r=0){
  if(p.x<-half+r||p.x>half-r||p.z<-half+r||p.z>half-r)return false;
  for(const b of buckets[cellOf(p)]){const dx=p.x-clamp(p.x,b.minX,b.maxX),dz=p.z-clamp(p.z,b.minZ,b.maxZ);if(dx*dx+dz*dz<(r+.001)**2)return false;}
  return true;
 }
 function resolve(old,wanted,r=PLAYER_RADIUS){
  let p={...old},dx=wanted.x-old.x,dz=wanted.z-old.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.10));
  for(let i=0;i<n;i++){
   const x={x:p.x+dx/n,z:p.z};if(clear(x,r))p.x=x.x;
   const z={x:p.x,z:p.z+dz/n};if(clear(z,r))p.z=z.z;
  }p.y=wanted.y??p.y??0;return p;
 }
 function line(a,b,r=.02){const d=Math.hypot(b.x-a.x,b.z-a.z),n=Math.max(1,Math.ceil(d/.11));for(let i=0;i<=n;i++){const t=i/n;if(!clear({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},r))return false;}return true;}
 function clipHand(a,b){const d=Math.hypot(b.x-a.x,b.z-a.z),n=Math.max(1,Math.ceil(d/.05));let p={...a,y:b.y};for(let i=1;i<=n;i++){const t=i/n,q={x:a.x+(b.x-a.x)*t,y:b.y,z:a.z+(b.z-a.z)*t};if(!clear(q,.07))break;p=q;}return p;}
 const environment={resolve:(a,b)=>resolve(a,b,PLAYER_RADIUS),resolveHand:clipHand,surface:()=> 'floor',wallContact:()=>null};
 return {seed,bounds,count,center,cellOf,adjacent,distances,path,clear,resolve,line,clipHand,environment,walls,doors,spawnCell,hunterCell,random};
}
