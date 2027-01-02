// Independent, deterministic navigation for the hunter. No player input or
// camera tracking is used. All translation goes through the existing map collision.
import {createWideHalls,HALF,RISE,STAIRS} from './wide-halls-core.js?v=5';
const R=.48,DEFAULT_STEP=1.35;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=(x,z)=>({x,y:0,z});
const landing=(s,l)=>{const sign=Math.sign(s.z1-s.z0);return point(s.x,l?s.z1+sign*1.10:s.z0-sign*1.10);};
class Heap{
 constructor(){this.a=[];}
 push(id,cost){let a=this.a,i=a.length;a.push({id,cost});while(i){let p=(i-1)>>1;if(a[p].cost<=cost)break;a[i]=a[p];i=p;}a[i]={id,cost};}
 pop(){let a=this.a,top=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1].cost<a[j].cost)j++;if(a[j].cost>=last.cost)break;a[i]=a[j];i=j;}a[i]=last;}return top;}
}
export function createHunterGrid(floor){
 const STEP=floor.navStep??DEFAULT_STEP, minX=floor.navStep?floor.bounds.minX:-HALF,minZ=floor.navStep?floor.bounds.minZ:-HALF,maxX=floor.navStep?floor.bounds.maxX:HALF,maxZ=floor.navStep?floor.bounds.maxZ:HALF;
 const NX=Math.floor((maxX-minX)/STEP),NZ=Math.floor((maxZ-minZ)/STEP),OX=minX+STEP/2,OZ=minZ+STEP/2;
 const cells=Array.from({length:NX*NZ},(_,i)=>point(OX+(i%NX)*STEP,OZ+Math.floor(i/NX)*STEP));
 const valid=Uint8Array.from(cells,p=>floor.clear(p,R)?1:0),edges=new Map();
 function near(p){
  let x=Math.max(0,Math.min(NX-1,Math.round((p.x-OX)/STEP))),z=Math.max(0,Math.min(NZ-1,Math.round((p.z-OZ)/STEP))),best=-1,bestD=Infinity;
  for(let range=1;range<=4&&best<0;range++){for(let j=Math.max(0,z-range);j<=Math.min(NZ-1,z+range);j++)for(let i=Math.max(0,x-range);i<=Math.min(NX-1,x+range);i++){
   let id=j*NX+i,d=dist(p,cells[id]);if(valid[id]&&d<bestD&&floor.line(p,cells[id],R)){best=id;bestD=d;}
  }}return best;
 }
 function neighbors(id){if(edges.has(id))return edges.get(id);const x=id%NX,z=Math.floor(id/NX),out=[];
  for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dz)continue;let i=x+dx,j=z+dz,q=j*NX+i;if(i<0||i>=NX||j<0||j>=NZ||!valid[q])continue;if(floor.line(cells[id],cells[q],R))out.push([q,Math.hypot(dx,dz)*STEP]);}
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
  const smooth=[];let cur=a;for(let i=0;i<path.length;){let j=i;for(let k=Math.min(i+28,path.length-1);k>i;k--)if(floor.line(cur,path[k],R)){j=k;break;}smooth.push(path[j]);cur=path[j];i=j+1;}
  return smooth;
 }
 return {route,valid,cells};
}
export const HUNTER={patrol:2.35,stalk:2.35,investigate:6.0,search:4.2,detectionRadius:22,halfFov:Math.PI*85/180,closeSense:2.6,hearingRadius:34,searchSeconds:60,chase:11,intercept:12,stair:8,climb:6.5,jump:2.15,climbCap:3.12,catchRadius:.87};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const length=(path,start)=>path.reduce((d,p,i)=>d+dist(i?path[i-1]:start,p),0);
const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
export function createHunter({spawn=point(-30.5,0),world=createWideHalls()}={}){
 const grids=world.floors.map(createHunterGrid);
 const patrol=world.patrol??world.floors.map(f=>[point(-30.5,0),point(-2,0),point(25,0),point(25,-26),point(-27,-26),point(-27,27),point(25,27),point(41,52)].filter(p=>f.clear(p,R)));
 const first=world.hunterSpawn??spawn;const initial=world.floors[0].clear(first,R)?first:(world.patrol?.[0]?.[0]??point(-27,-26));
 const h={world,grids,patrol,spawn:{...initial}};resetHunter(h);return h;
}
export function resetHunter(h){h.world.reset();if(h.world.imported)h.world.nav.base=h.world.surfaceAt(h.spawn);Object.assign(h,{pos:{...h.spawn},yaw:-Math.PI/2,speed:0,cruise:0,mode:'patrol',strategy:'patrol',motion:'ground',lastSeen:null,lastSense:null,seenAt:-Infinity,estimate:{x:0,z:0},investigation:null,searchPlan:null,heardAt:-Infinity,lookUntil:0,lookYaw:0,patrolIndex:0,patrolLevel:0,path:[],repath:0,routeKey:'',stairTarget:null,caught:false,elapsed:0,jump:null,jumpCooldown:0,planCheck:0,wall:null,fallVelocity:0,jumpCount:0,climbCount:0});}
function targetPath(h,target){
 const nav=h.world.nav,level=nav.level;
 if(nav.stair){const s=nav.stair,end=target.level===0?0:1;h.stairTarget={s,end};return [landing(s,end)];}
 if(level===target.level)return h.grids[level].route(h.pos,target);
 // Score both stairs by the actual collision-safe path on each floor.
 let best=null,cost=Infinity;
 for(const s of STAIRS){const entry=landing(s,level),exit=landing(s,target.level),path=h.grids[level].route(h.pos,entry);if(!path.length)continue;const tail=h.grids[target.level].route(exit,target);if(!tail.length)continue;const score=length(path,h.pos)+dist(entry,exit)+length(tail,exit);if(score<cost){best={s,end:target.level,path};cost=score;}}
 if(!best)return [];
 h.stairTarget={s:best.s,end:best.end};return [...best.path,landing(best.s,best.end)];
}
function clearTarget(f,target,origin){
 if(f.clear(target,R))return target;let best=null,bd=Infinity;
 for(let r=.20;r<=2&&!best;r+=.20)for(let i=0;i<16;i++){const a=i*Math.PI/8,q=point(target.x+Math.cos(a)*r,target.z+Math.sin(a)*r);if(f.clear(q,R)&&dist(origin,q)<bd&&f.line(target,q,.025)){best=q;bd=dist(origin,q);}}
 return best?{...best,level:target.level,y:target.y??0}:null;
}
function predict(f,p,velocity,seconds){
 let result=p;for(let t=.1;t<=seconds+.001;t+=.1){const q={...p,x:p.x+velocity.x*t,z:p.z+velocity.z*t};if(!f.clear(q,R)||!f.line(result,q,R))break;result=q;}return result;
}
// Find a real wall face near an elevated player and a collision-clear body
// location from which the hunter can pull up to that face.
export function hunterWall(f,player){
 if(f.hunterWall)return f.hunterWall(player);
 let best=null,score=Infinity;
 for(const w of f.walls){for(const [axis,v,other,lo,hi,n] of [['x',w.minX,'z',w.minZ,w.maxZ,-1],['x',w.maxX,'z',w.minZ,w.maxZ,1],['z',w.minZ,'x',w.minX,w.maxX,-1],['z',w.maxZ,'x',w.minX,w.maxX,1]]){
  const gap=(player[axis]-v)*n;if(gap<.10||gap>1.35||player[other]<lo-.15||player[other]>hi+.15)continue;
  const p={x:player.x,z:player.z,y:0};p[axis]=v+n*(R+.13);p[other]=clamp(player[other],lo+.09,hi-.09);
  if(!f.clear(p,R)||!f.line(player,p,.025))continue;const d=dist(player,p)+gap*.3;
  if(d<score){score=d;best={point:p,normal:axis==='x'?{x:n,z:0}:{x:0,z:n},surface:v,axis};}
 }}return best;
}
// A vault is a continuous, validated ballistic arc. No route can jump
// through full-height walls, stair shafts or doorway lintels.
export function planHunterJump(f,from,to,{height=HUNTER.jump,duration=null}={}){
 if(!f.clear(from,R)||!f.clear(to,R))return null;const gap=dist(from,to),base=f.elevation?.(from);
 if(gap>7.8)return null;duration??=clamp(gap/9.2,.62,.95);
 const steps=Math.max(30,Math.ceil(gap/.075));
 for(let i=0;i<=steps;i++){const t=i/steps,y=4*height*t*(1-t),p={x:from.x+(to.x-from.x)*t,z:from.z+(to.z-from.z)*t};if(base!=null&&Math.abs((f.elevation(p)??Infinity)-base)>.34||!f.airClear(p,R,y,2.25))return null;}
 return {from:point(from.x,from.z),to:point(to.x,to.z),height,duration,time:0};
}
function beginJump(h,plan,strategy){h.jump=plan;h.motion='jump';h.strategy=strategy;h.jumpCount++;h.jumpCooldown=.8;h.path=[];h.repath=0;h.wall=null;}
function turn(h,dx,dz,dt){if(Math.hypot(dx,dz)<1e-6)return;const want=Math.atan2(-dx,-dz);h.yaw+=angle(want,h.yaw)*(1-Math.exp(-dt*(h.mode==='chase'?24:8)));}
function leapStep(h,dt){
 const j=h.jump,old=h.pos;j.time=Math.min(j.duration,j.time+dt);const t=j.time/j.duration;
 h.pos={x:j.from.x+(j.to.x-j.from.x)*t,z:j.from.z+(j.to.z-j.from.z)*t,y:j.kind?j.height*clamp(Math.min(t,1-t)/.35,0,1):4*j.height*t*(1-t)};
 if(h.world.imported)h.world.nav.base=h.world.surfaceAt(h.pos);h.speed=dist(old,h.pos)/dt;turn(h,j.to.x-j.from.x,j.to.z-j.from.z,dt);
 if(t>=1){h.pos.y=0;h.jump=null;h.motion='ground';h.repath=0;h.path=[];}return h;
}
function releaseWall(h){h.motion='fall';h.wall=null;h.fallVelocity=0;h.repath=0;}
function fallStep(h,dt){h.pos.y=Math.max(0,h.pos.y+h.fallVelocity*dt-.5*15*dt*dt);h.fallVelocity-=15*dt;h.speed=0;if(!h.pos.y){h.motion='ground';h.repath=0;}return h;}
// Restrict knowledge to a real sighting, a noisy region, or remembered
// locations. Never update the exact target from a hidden player's position.
function closestCell(h,p,level,radius=5,exclude=[]){
 const grid=h.grids[level];if(!grid)return null;
 let best=null,score=radius;
 for(let i=0;i<grid.cells.length;i++){
  if(!grid.valid[i])continue;const q=grid.cells[i],d=dist(q,p);
  if(d<score&&exclude.every(e=>dist(e,q)>2.3)){best=q;score=d;}
 }
 return best?{...best,level}:null;
}
function startSearch(h,origin){
 const heading=Math.hypot(h.estimate.x,h.estimate.z)>.7?Math.atan2(h.estimate.z,h.estimate.x):Math.atan2(-Math.cos(h.yaw),-Math.sin(h.yaw));
 const points=[];
 // Look down the likely continuation first, then both side passages and back.
 const offsets=[0,Math.PI/2,-Math.PI/2,Math.PI,Math.PI/4,-Math.PI/4];
 for(let i=0;i<offsets.length&&points.length<4;i++){
  const a=heading+offsets[i],r=i===0?5.8:4.8,q=closestCell(h,point(origin.x+Math.cos(a)*r,origin.z+Math.sin(a)*r),origin.level,3.5,[origin,...points]);
  if(q)points.push(q);
 }
 h.searchPlan={origin:{...origin},points,index:0,until:h.elapsed+HUNTER.searchSeconds};
 h.lookUntil=h.elapsed+.85;h.lookYaw=h.yaw;h.mode='search';h.investigation=null;
 h.path=[];h.repath=0;h.routeKey='';if(!h.world.nav.stair)h.stairTarget=null;
}
function forget(h){
 h.mode='patrol';h.lastSeen=null;h.lastSense=null;h.estimate={x:0,z:0};h.investigation=null;h.searchPlan=null;h.lookUntil=0;
}
function sense(h,player,playerLevel,playerBase,playerStair,playerSpeed){
 const nav=h.world.nav,f=h.world.floors[nav.level],py=player.y||0,d=dist(h.pos,player),dy=Math.abs(nav.base+h.pos.y-playerBase-py);
 const sameFloor=!nav.stair&&!playerStair&&nav.level===playerLevel;
 const sharedStair=!!(nav.stair||playerStair)&&(!nav.stair||!playerStair||nav.stair.id===playerStair.id)&&dy<2.55&&d<9;
 const valid=!!h.world.floors[playerLevel]&&Number.isFinite(player.x)&&Number.isFinite(player.z)&&Math.abs(player.x)<HALF&&Math.abs(player.z)<HALF;
 const bearing=Math.atan2(-(player.x-h.pos.x),-(player.z-h.pos.z));
 const inFov=d<HUNTER.closeSense||Math.abs(angle(bearing,h.yaw))<=HUNTER.halfFov;
 const inRange=valid&&(sameFloor||sharedStair)&&Math.hypot(d,dy)<=HUNTER.detectionRadius;
 const visible=inRange&&inFov&&dy<4.2&&f.sight({...h.pos,y:h.pos.y+1.75},{...player,y:playerBase-nav.base+py+1.36},!!(nav.stair||playerStair));
 if(visible){
  const dest=nav.stair?(playerBase>=nav.base?1:0):1-nav.level;
  const observed=playerStair?{...landing(playerStair,dest),level:dest}:{x:player.x,z:player.z,y:py,level:playerLevel};
  if(!h.lastSense||h.lastSense.level!==observed.level||h.elapsed-h.lastSense.t>.4){h.lastSense={...observed,t:h.elapsed};h.estimate={x:0,z:0};}
  else{const t=h.elapsed-h.lastSense.t;if(t>.05){const vx=(observed.x-h.lastSense.x)/t,vz=(observed.z-h.lastSense.z)/t,l=Math.hypot(vx,vz),scale=l>12?12/l:1;h.estimate.x=h.estimate.x*.45+vx*scale*.55;h.estimate.z=h.estimate.z*.45+vz*scale*.55;h.lastSense={...observed,t:h.elapsed};}}
  h.lastSeen={...observed};h.seenAt=h.elapsed;h.mode='chase';h.investigation=null;h.searchPlan=null;h.lookUntil=0;
 }else if(h.mode==='chase'&&h.lastSeen){
  // Lost sight: the last confirmed location is fixed, not continuously
  // replaced. Move toward it and check adjacent passages if empty.
  const ahead={...h.lastSeen,x:h.lastSeen.x+h.estimate.x*.8,z:h.lastSeen.z+h.estimate.z*.8};
  if(h.world.floors[ahead.level].clear(ahead,R))h.lastSeen=ahead;
  h.mode='investigate';h.investigation={target:{...h.lastSeen,y:0},until:h.elapsed+15,reason:'sight'};h.lastSense=null;
 }else if(h.mode==='investigate'){
  const v=h.investigation;
  if(!v||h.elapsed>=v.until)forget(h);
  else if(nav.level===v.target.level&&!nav.stair&&dist(h.pos,v.target)<.85)startSearch(h,v.target);
 }else if(h.mode==='search'){
  const plan=h.searchPlan;
  if(!plan||h.elapsed>=plan.until)forget(h);
  else if(h.elapsed>=h.lookUntil){
   const q=plan.points[plan.index];
   if(!q){const until=plan.until,a=h.elapsed*2.4;h.estimate={x:Math.cos(a),z:Math.sin(a)};startSearch(h,plan.origin);h.searchPlan.until=until;}
   else if(nav.level===q.level&&!nav.stair&&dist(h.pos,q)<.75){plan.index++;h.lookUntil=h.elapsed+.85;h.lookYaw=h.yaw;h.path=[];h.repath=0;}
  }
 }else if(valid&&(sameFloor||sharedStair)&&playerSpeed>2.7&&d<=Math.min(HUNTER.hearingRadius,7+1.65*playerSpeed)&&h.elapsed-h.heardAt>4){
  // Footsteps can be heard outside the sight radius, but only as a coarse
  // 5 m region. A sound cue is sampled once and never follows the player.
  const coarse=point(Math.round(player.x/5)*5,Math.round(player.z/5)*5),q=closestCell(h,coarse,playerLevel,5);
  h.heardAt=h.elapsed;
  if(q){h.mode='investigate';h.investigation={target:q,until:h.elapsed+16,reason:'sound'};h.estimate={x:0,z:0};}
 }
 return {visible,sameFloor,sharedStair,d,dy,py};
}
export function stepHunter(h,{dt,player,playerLevel=0,playerBase=playerLevel*RISE,playerSpeed=0,playerStair=null,active=true}){
 dt=Math.min(.06,Math.max(0,dt||0));if(!active||h.caught||!dt){h.speed=0;return h;}
 h.elapsed+=dt;h.jumpCooldown=Math.max(0,h.jumpCooldown-dt);h.planCheck=Math.max(0,h.planCheck-dt);
 const nav=h.world.nav,f=h.world.floors[nav.level],previousMode=h.mode;
 const {visible,sameFloor,sharedStair,d,dy,py}=sense(h,player,playerLevel,playerBase,playerStair,playerSpeed);
 if(h.mode!==previousMode){h.path=[];h.repath=0;h.routeKey='';if(!nav.stair)h.stairTarget=null;}
 if(h.mode!=='chase')h.cruise=Math.min(h.cruise,h.mode==='investigate'?HUNTER.investigate:HUNTER.search);
 // No contact through walls, across floors, or above/below the body.
 if((sameFloor||sharedStair)&&visible&&d<HUNTER.catchRadius&&dy<1.15&&f.line(h.pos,player,.025,!!(nav.stair||playerStair))&&h.elapsed>3){h.caught=true;h.speed=0;return h;}
 if(h.jump)return leapStep(h,dt);
 if(h.motion==='fall')return fallStep(h,dt);
 // At each search stop, actually scan the surroundings rather than
 // rotating toward the hidden player. Sight remains active during scans.
 if((h.mode==='search'||h.mode==='patrol')&&h.elapsed<h.lookUntil){
  const phase=1-clamp((h.lookUntil-h.elapsed)/.85,0,1);
  h.yaw=h.lookYaw+Math.sin(phase*Math.PI*2)*.95;h.speed=0;h.cruise=0;h.strategy='look-around';return h;
 }
 let target=h.mode==='chase'&&h.lastSeen?{...h.lastSeen}:h.mode==='investigate'&&h.investigation?{...h.investigation.target}:h.mode==='search'&&h.searchPlan?.points[h.searchPlan.index]?{...h.searchPlan.points[h.searchPlan.index]}:null;
 let wall=h.mode==='chase'&&target&&target.y>.85&&target.level===nav.level&&!nav.stair?hunterWall(f,target):null;
 if(h.motion==='climb'){
  if(!wall||dist(h.pos,wall.point)>.95||target.y<.65){releaseWall(h);return fallStep(h,dt);}
  h.wall=wall;const desired=Math.min(HUNTER.climbCap,target.y,wall.maxY??Infinity),rise=clamp(desired-h.pos.y,-HUNTER.climb*dt,HUNTER.climb*dt);h.pos.y+=rise;h.speed=Math.abs(rise)/dt;turn(h,-wall.normal.x,-wall.normal.z,dt);h.strategy='wall-climb';return h;
 }
 if(wall&&dist(h.pos,wall.point)<.35&&target.y>.85){
  h.motion='climb';h.wall=wall;h.climbCount++;h.path=[];h.repath=0;h.strategy='wall-climb';h.speed=0;return h;
 }
 h.strategy=h.mode;
 if(!target){
  let p=h.patrol[h.patrolLevel][h.patrolIndex%h.patrol[h.patrolLevel].length]??point(-2,0);
  if(nav.level===h.patrolLevel&&!nav.stair&&dist(h.pos,p)<1){h.patrolIndex++;if(h.patrolIndex>=h.patrol[h.patrolLevel].length){h.patrolIndex=0;h.patrolLevel=(h.patrolLevel+1)%h.patrol.length;}p=h.patrol[h.patrolLevel][h.patrolIndex];h.lookUntil=h.elapsed+.85;h.lookYaw=h.yaw;h.path=[];h.repath=0;h.speed=0;h.cruise=0;h.strategy='look-around';return h;}
  target={...p,level:h.patrolLevel};
 }else if(wall){target={...wall.point,level:target.level,y:target.y};h.strategy='wall-approach';}
 else if(h.mode==='chase'&&target.level===nav.level&&!nav.stair){
  const speed=Math.hypot(h.estimate.x,h.estimate.z);
  if(speed>1.3&&d>3.0){const horizon=clamp(d/HUNTER.chase,.25,.85);const lead=predict(f,target,h.estimate,horizon);if(dist(lead,target)>.7){target=lead;h.strategy='intercept';}}

 }
 const snapped=clearTarget(h.world.floors[target.level],target,h.pos);if(snapped)target=snapped;
 const canLeap=(h.mode==='chase'||h.mode==='investigate')&&!nav.stair&&!h.stairTarget&&!wall&&h.jumpCooldown<=0&&h.planCheck<=0&&target.level===nav.level;
 if(canLeap){
  h.planCheck=.15;const gap=dist(h.pos,target),direct=f.line(h.pos,target,R);
  if(!direct&&gap>1.2){
   for(const span of [7.4,6.2,5.1,4.0,3.0,2.2,1.5]){const travel=Math.min(gap,span);if(travel<1.2)continue;const to=point(h.pos.x+(target.x-h.pos.x)*travel/gap,h.pos.z+(target.z-h.pos.z)*travel/gap);if(f.line(h.pos,to,R))continue;let plan=null;for(const height of [2.38,2.8,3.15])if(plan=planHunterJump(f,h.pos,to,{height}))break;if(plan){beginJump(h,plan,'vault');return leapStep(h,dt);}}
   // No jump fits, so climb the wall or squeeze through the gap.
   for(const span of [1.2,1.8,2.5,3.2,4]){if(!f.passage||span>gap+.5)break;const travel=Math.min(gap,span),to=point(h.pos.x+(target.x-h.pos.x)*travel/gap,h.pos.z+(target.z-h.pos.z)*travel/gap),way=f.passage(h.pos,to,R);
    if(way){beginJump(h,{...way,from:point(h.pos.x,h.pos.z),to,duration:(travel+way.height*2)/(way.kind==='climb'?5:3.5),time:0},way.kind);if(way.kind==='climb')h.climbCount++;return leapStep(h,dt);}}
  }else if(direct&&visible&&(py>.95&&d<7.4||h.elapsed>1.5&&gap>3.8&&gap<7.25)){
   const travel=Math.min(gap,6.8),to=gap>.01?point(h.pos.x+(target.x-h.pos.x)*travel/gap,h.pos.z+(target.z-h.pos.z)*travel/gap):point(h.pos.x,h.pos.z);
   const plan=planHunterJump(f,h.pos,to);if(plan){beginJump(h,plan,'leap');return leapStep(h,dt);}
  }
 }
 const key=target.level+':'+h.mode+':'+h.strategy+(h.mode==='search'?':'+h.searchPlan?.index:'');h.repath-=dt;
 if(nav.stair||h.stairTarget){
  const s=nav.stair??h.stairTarget.s,end=h.stairTarget?.end??target.level;
  if(nav.stair)h.path=[landing(s,end)];
  else if(nav.level===end){const exit=landing(s,end);if(dist(h.pos,exit)<.18){h.stairTarget=null;h.path=[];h.repath=0;}else h.path=[exit];}
  else if(!nav.stair&&target.level===nav.level&&h.mode!=='patrol'){h.stairTarget=null;h.path=[];h.repath=0;}
 }
 if(!nav.stair&&!h.stairTarget&&h.mode!=='patrol'&&nav.level===target.level&&f.line(h.pos,target,R)){h.path=[target];h.routeKey=key;}
 else if(!nav.stair&&!h.stairTarget&&(h.repath<=0||h.routeKey!==key)){h.path=targetPath(h,target);h.repath=h.mode==='chase'?.23:.58;h.routeKey=key;}
 while(h.path.length&&dist(h.pos,h.path[0])<.15)h.path.shift();
 if(!h.path.length){h.speed=0;h.cruise=Math.max(0,h.cruise-dt*32);return h;}
 const v=h.mode==='chase'?(nav.stair?HUNTER.stair:h.strategy==='intercept'?HUNTER.intercept:HUNTER.chase):h.mode==='investigate'?HUNTER.investigate:h.mode==='search'?HUNTER.search:HUNTER.patrol;
 h.cruise+=clamp(v-h.cruise,-dt*40,dt*32);
 let budget=h.cruise*dt,moved=0,heading=null;
 // Consume remaining travel around a real corner rather than braking to a
 // stop at every waypoint. Collision remains checked by map subdivision.
 for(let i=0;i<5&&budget>1e-5&&h.path.length;i++){
  const q=h.path[0],gap=dist(h.pos,q);if(gap<.12){h.path.shift();continue;}
  const travel=Math.min(gap,budget),dx=(q.x-h.pos.x)/gap,dz=(q.z-h.pos.z)/gap,before=h.pos;
  h.pos=h.world.resolve(before,point(before.x+dx*travel,before.z+dz*travel),R);const actual=dist(before,h.pos);moved+=actual;budget-=travel;heading={dx,dz};
  if(actual<travel*.32){h.repath=0;h.path=[];if(!nav.stair)h.stairTarget=null;break;}
  if(dist(h.pos,q)<.15)h.path.shift();else break;
 }
 h.speed=moved/dt;if(heading)turn(h,heading.dx,heading.dz,dt);return h;
}
