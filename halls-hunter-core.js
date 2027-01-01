// Independent, deterministic navigation for the hunter. No player input or
// camera tracking is used. All translation goes through the existing map collision.
import {createWideHalls,HALF,RISE,STAIRS} from './wide-halls-core.js?v=2';
const R=.48,STEP=1.35,N=Math.floor((HALF*2)/STEP),O=-HALF+STEP/2;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=(x,z)=>({x,y:0,z});
const landing=(s,l)=>{const sign=Math.sign(s.z1-s.z0);return point(s.x,l?s.z1+sign*1.10:s.z0-sign*1.10);};
class Heap{
 constructor(){this.a=[];}
 push(id,cost){let a=this.a,i=a.length;a.push({id,cost});while(i){let p=(i-1)>>1;if(a[p].cost<=cost)break;a[i]=a[p];i=p;}a[i]={id,cost};}
 pop(){let a=this.a,top=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1].cost<a[j].cost)j++;if(a[j].cost>=last.cost)break;a[i]=a[j];i=j;}a[i]=last;}return top;}
}
export function createHunterGrid(floor){
 const cells=Array.from({length:N*N},(_,i)=>point(O+(i%N)*STEP,O+Math.floor(i/N)*STEP));
 const valid=Uint8Array.from(cells,p=>floor.clear(p,R)?1:0),edges=new Map();
 function near(p){
  let x=Math.max(0,Math.min(N-1,Math.round((p.x-O)/STEP))),z=Math.max(0,Math.min(N-1,Math.round((p.z-O)/STEP))),best=-1,bestD=Infinity;
  for(let range=1;range<=4&&best<0;range++){for(let j=Math.max(0,z-range);j<=Math.min(N-1,z+range);j++)for(let i=Math.max(0,x-range);i<=Math.min(N-1,x+range);i++){
   let id=j*N+i,d=dist(p,cells[id]);if(valid[id]&&d<bestD&&floor.line(p,cells[id],R)){best=id;bestD=d;}
  }}return best;
 }
 function neighbors(id){if(edges.has(id))return edges.get(id);const x=id%N,z=Math.floor(id/N),out=[];
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dz)continue;let i=x+dx,j=z+dz,q=j*N+i;if(i<0||i>=N||j<0||j>=N||!valid[q])continue;if(floor.line(cells[id],cells[q],R))out.push([q,Math.hypot(dx,dz)*STEP]);}
  edges.set(id,out);return out;
 }
 function route(a,b){
  if(floor.line(a,b,R))return [point(b.x,b.z)];
  const start=near(a),goal=near(b);if(start<0||goal<0)return [];
  const heap=new Heap(),g=new Float32Array(cells.length).fill(Infinity),parent=new Int32Array(cells.length).fill(-1),done=new Uint8Array(cells.length);
  g[start]=0;heap.push(start,dist(cells[start],cells[goal]));
  while(heap.a.length){const {id}=heap.pop();if(done[id])continue;done[id]=1;if(id===goal)break;
   for(const [q,c] of neighbors(id)){let n=g[id]+c;if(n<g[q]){g[q]=n;parent[q]=id;heap.push(q,n+dist(cells[q],cells[goal]));}}
  }
  if(!done[goal])return [];
  let path=[point(b.x,b.z)];for(let i=goal;i!==-1;i=parent[i]){path.push(cells[i]);if(i===start)break;}path.reverse();
  // Keep clearance while simplifying grid zig-zags.
  const smooth=[];let cur=a;for(let i=0;i<path.length;){let j=i;for(let k=Math.min(i+16,path.length-1);k>i;k--)if(floor.line(cur,path[k],R)){j=k;break;}smooth.push(path[j]);cur=path[j];i=j+1;}
  return smooth;
 }
 return {route,valid,cells};
}
export function createHunter({spawn=point(-30.5,0),world=createWideHalls()}={}){
 const grids=world.floors.map(createHunterGrid);
 const patrol=world.floors.map(f=>[point(-30.5,0),point(-2,0),point(25,0),point(25,-26),point(-27,-26),point(-27,27),point(25,27),point(41,52)].filter(p=>f.clear(p,R)));
 const initial=world.floors[0].clear(spawn,R)?spawn:point(-27,-26);
 const h={world,grids,patrol,pos:{...initial},spawn:{...initial},yaw:0,speed:0,mode:'patrol',lastSeen:null,memory:0,patrolIndex:0,patrolLevel:0,path:[],repath:0,routeKey:'',stairTarget:null,caught:false,elapsed:0};
 return h;
}
export function resetHunter(h){h.world.reset();Object.assign(h,{pos:{...h.spawn},yaw:0,speed:0,mode:'patrol',lastSeen:null,memory:0,patrolIndex:0,patrolLevel:0,path:[],repath:0,routeKey:'',stairTarget:null,caught:false,elapsed:0});}
function targetPath(h,target){
 const nav=h.world.nav,level=nav.level;
 if(nav.stair){const s=nav.stair,end=target.level===0?0:1;h.stairTarget={s,end};return [landing(s,end)];}
 if(h.stairTarget){
  const {s,end}=h.stairTarget;if(level===end){h.stairTarget=null;}else return [landing(s,level),landing(s,end)];
 }
 if(level===target.level)return h.grids[level].route(h.pos,target);
 // Choose a reachable stair; include both approach and destination path cost.
 let best=null,cost=Infinity;
 for(const s of STAIRS){const entry=landing(s,level),exit=landing(s,target.level),path=h.grids[level].route(h.pos,entry);if(!path.length)continue;const score=path.reduce((d,p,i)=>d+dist(i?path[i-1]:h.pos,p),0)+dist(entry,exit)+dist(exit,target);if(score<cost){best={s,end:target.level,path};cost=score;}}
 if(!best)return [];
 h.stairTarget={s:best.s,end:best.end};return [...best.path,landing(best.s,best.end)];
}
export function stepHunter(h,{dt,player,playerLevel=0,playerBase=playerLevel*RISE,playerSpeed=0,playerStair=null,active=true}){
 dt=Math.min(.06,Math.max(0,dt||0));if(!active||h.caught||!dt){h.speed=0;return h;}
 h.elapsed+=dt;const nav=h.world.nav,dy=Math.abs(nav.base-playerBase-(player.y||0)),d=dist(h.pos,player),same=dy<1.7&&((nav.stair&&playerStair&&nav.stair.id===playerStair.id)||(!nav.stair&&!playerStair&&nav.level===playerLevel));
 const sharedStair=!!(nav.stair||playerStair)&&(!nav.stair||!playerStair||nav.stair.id===playerStair.id)&&dy<2.4&&d<9;
 const visible=(same||sharedStair)&&d<30&&h.world.floors[nav.level].line(h.pos,player,.025,!!(nav.stair||playerStair));
 const audible=same&&d<Math.min(12,3+Math.max(0,playerSpeed)*.8);
 if(visible||audible){const destination=nav.stair? (playerBase>=nav.base?1:0):1-nav.level;h.lastSeen=playerStair?{...landing(playerStair,destination),level:destination}:{x:player.x,z:player.z,level:playerLevel};h.memory=7;h.mode='chase';}
 else if(h.memory>0&&h.lastSeen){h.memory-=dt;h.mode='search';if(dist(h.pos,h.lastSeen)<.85&&nav.level===h.lastSeen.level&&!nav.stair)h.memory=0;}
 else{h.mode='patrol';h.lastSeen=null;}
 if(same&&visible&&d<.82&&dy<1.15&&h.elapsed>3){h.caught=true;h.speed=0;return h;}
 let target=h.lastSeen;
 if(!target){let p=h.patrol[h.patrolLevel][h.patrolIndex%h.patrol[h.patrolLevel].length];if(!p)p=point(-2,0);
  if(nav.level===h.patrolLevel&&!nav.stair&&dist(h.pos,p)<1){h.patrolIndex++;if(h.patrolIndex>=h.patrol[h.patrolLevel].length){h.patrolIndex=0;h.patrolLevel=1-h.patrolLevel;}p=h.patrol[h.patrolLevel][h.patrolIndex];}
  target={...p,level:h.patrolLevel};
 }
 // Exact position may hug a wall too closely for the larger hunter.
 if(!h.world.floors[target.level].clear(target,R)&&!nav.stair){
  const f=h.world.floors[target.level];let best=null,bd=Infinity;for(let r=.25;r<=1.5&&!best;r+=.25)for(let i=0;i<12;i++){const a=i*Math.PI/6,q=point(target.x+Math.cos(a)*r,target.z+Math.sin(a)*r);if(f.clear(q,R)&&dist(h.pos,q)<bd){best=q;bd=dist(h.pos,q);}}if(best)target={...best,level:target.level};
 }
 const key=target.level+':'+h.mode;
 h.repath-=dt;
 if(nav.stair||h.stairTarget){
  // Never reroute halfway across a stair. First finish the current landing.
  const s=nav.stair??h.stairTarget.s,end=h.stairTarget?.end??target.level;
  if(nav.stair){h.path=[landing(s,end)];}
  else if(nav.level===end){const exit=landing(s,end);if(dist(h.pos,exit)<.18){h.stairTarget=null;h.path=[];h.repath=0;}else h.path=[exit];}
 } 
 if(!nav.stair&&!h.stairTarget&&h.mode==='chase'&&nav.level===target.level&&h.world.floors[nav.level].line(h.pos,target,R)){h.path=[target];h.routeKey=key;}
 else if(!nav.stair&&!h.stairTarget&&(h.repath<=0||h.routeKey!==key)){
  h.path=targetPath(h,target);h.repath=h.mode==='chase'?.46:.85;h.routeKey=key;
 }
 while(h.path.length&&dist(h.pos,h.path[0])<.18)h.path.shift();
 const q=h.path[0];if(!q){h.speed=0;return h;}
 const gap=dist(h.pos,q),v=h.mode==='chase'?5.0:h.mode==='search'?3.25:1.85;
 const move=Math.min(gap,dt*v),dx=(q.x-h.pos.x)/Math.max(.001,gap),dz=(q.z-h.pos.z)/Math.max(.001,gap);
 const before=h.pos;h.pos=h.world.resolve(h.pos,point(h.pos.x+dx*move,h.pos.z+dz*move),R);
 h.speed=dist(before,h.pos)/dt;
 const want=Math.atan2(-dx,-dz),diff=Math.atan2(Math.sin(want-h.yaw),Math.cos(want-h.yaw));h.yaw+=diff*(1-Math.exp(-dt*14));
 if(h.speed<.1&&!nav.stair){h.repath=0;h.path=[];h.stairTarget=null;}
 return h;
}
