// A two-minute, non-graphic escape round. No collectible or escape objective.
import {zoneKey,blocked,moveInFacility,stepDoors} from './facility-core.js?v=3';
export const ROUND_TIME=120,HUNTER_RADIUS=.42,STEP=.5;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const heading=(a,b)=>Math.atan2(-(b.x-a.x),-(b.z-a.z));
function staticBlocked(layout,x,z,r=HUNTER_RADIUS){
 const zone=zoneKey(layout,x,z);if(zone==='.'||zone==='V')return true;
 return layout.solids.some(a=>{const dx=x-clamp(x,a.minX,a.maxX),dz=z-clamp(z,a.minZ,a.maxZ);return dx*dx+dz*dz<r*r;});
}
export function clearLine(layout,a,b,r=.055,allowVent=false,ignoreDoors=false){
 const n=Math.max(1,Math.ceil(distance(a,b)/.15));
 for(let i=1;i<n;i++){const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n;
  if(ignoreDoors?staticBlocked(layout,x,z,r):blocked(layout,x,z,r,allowVent))return false;
 }return true;
}
// Reusable half-metre navigation graph, compiled once per floor. Geometry
// includes walls and props; closed doors remain traversable in the planned
// route because the Warden can operate them, but movement respects collision.
export function buildNavigation(layout){
 const width=layout.grid[0].length*4/STEP,height=layout.grid.length*4/STEP;
 const nodes=new Array(width*height).fill(null),free=[];
 for(let z=0;z<height;z++)for(let x=0;x<width;x++){
  const p={x:(x+.5)*STEP,z:(z+.5)*STEP,id:z*width+x};
  if(!staticBlocked(layout,p.x,p.z)){p.edges=[];nodes[p.id]=p;free.push(p);}
 }
 const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
 for(const p of free){const x=p.id%width,z=Math.floor(p.id/width);
  for(const [dx,dz] of directions){const nx=x+dx,nz=z+dz;if(nx<0||nz<0||nx>=width||nz>=height)continue;const q=nodes[nz*width+nx];if(!q||!clearLine(layout,p,q,HUNTER_RADIUS,false,true))continue;
   if(dx&&dz&&(!nodes[z*width+nx]||!nodes[nz*width+x]))continue;
   p.edges.push({id:q.id,cost:Math.hypot(dx,dz)*STEP});
  }
 }
 return {layout,nodes,free,width,height};
}
export function nearestNode(nav,p,max=Infinity){
 let best=null,bestD=max*max;
 for(const n of nav.free){const d=(n.x-p.x)**2+(n.z-p.z)**2;if(d<bestD){best=n;bestD=d;}}return best;
}
class Heap{
 constructor(){this.a=[];}
 push(v){const a=this.a;a.push(v);let i=a.length-1;while(i>0){const p=(i-1)>>1;if(a[p].priority<=v.priority)break;a[i]=a[p];i=p;}a[i]=v;}
 pop(){const a=this.a,first=a[0],last=a.pop();if(a.length){let i=0;while(true){let l=i*2+1;if(l>=a.length)break;let r=l+1,c=r<a.length&&a[r].priority<a[l].priority?r:l;if(a[c].priority>=last.priority)break;a[i]=a[c];i=c;}a[i]=last;}return first;}
}
export function navigate(nav,from,to){
 // A target in a closed lift or narrow duct is projected onto the nearest
 // reachable walkable node, rather than allowing the creature through a wall.
 const start=nearestNode(nav,from,2.5),goal=nearestNode(nav,to,5);if(!start||!goal)return [];
 if(start.id===goal.id)return [{x:goal.x,z:goal.z}];
 const costs=new Float32Array(nav.nodes.length);costs.fill(Infinity);
 const parent=new Int32Array(nav.nodes.length);parent.fill(-1);
 costs[start.id]=0;const heap=new Heap();heap.push({id:start.id,priority:distance(start,goal),cost:0});let found=false;
 while(heap.a.length){const cur=heap.pop();if(cur.cost>costs[cur.id]+.0001)continue;if(cur.id===goal.id){found=true;break;}
  for(const edge of nav.nodes[cur.id].edges){const cost=cur.cost+edge.cost;if(cost+1e-5<costs[edge.id]){costs[edge.id]=cost;parent[edge.id]=cur.id;heap.push({id:edge.id,cost,priority:cost+distance(nav.nodes[edge.id],goal)});}}
 }
 if(!found)return [];
 const raw=[];for(let at=goal.id;at!==-1;at=parent[at]){raw.push(nav.nodes[at]);if(at===start.id)break;}raw.reverse();
 const route=[];let origin=from,i=0;
 while(i<raw.length){let j=i;for(let k=i+1;k<Math.min(raw.length,i+13);k++){if(clearLine(nav.layout,origin,raw[k],HUNTER_RADIUS,false,true))j=k;else break;}
  route.push({x:raw[j].x,z:raw[j].z});origin=raw[j];i=j+1;
 }return route;
}
export function createRound(floors,seed=7){
 const layout=floors.get(1),start={x:29.8,z:14.2};
 // Deliberately start well outside the entrance and not in the player's room.
 const spawn=staticBlocked(layout,start.x,start.z)?layout.cells.find(c=>c.zone==='H'&&c.x>=25):start;
 return {phase:'ready',elapsed:0,remaining:ROUND_TIME,stamina:100,exhausted:false,decoys:2,decoy:null,hidden:null,seed,nav:new Map(),
  hunter:{x:spawn.x,z:spawn.z,level:1,yaw:Math.PI/2,state:'patrol',moving:0,route:[],repath:0,target:null,memory:null,memoryTime:0,patrolIndex:0,wait:0,travel:0,travelTo:0,alert:0,blockedTime:0},
  cue:'',cueUntil:0,lastAnnounce:-1};
}
function say(round,text,seconds=3){round.cue=text;round.cueUntil=round.elapsed+seconds;}
export function startRound(round){round.phase='active';say(round,'Security anomaly detected. Stay out of sight.',4);return round;}
export function timerText(s){const n=Math.max(0,Math.ceil(s));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}
export function sprintAllowed(round,requested){return requested&&(round.phase!=='active'||(!round.exhausted&&round.stamina>0));}
export function updateStamina(round,dt,sprinting,moving,hidden=false){
 if(round.phase!=='active')return;
 if(sprinting&&moving&&!hidden){round.stamina=Math.max(0,round.stamina-dt*16);if(round.stamina<=0)round.exhausted=true;}
 else{round.stamina=Math.min(100,round.stamina+dt*(hidden?14:11));if(round.stamina>=28)round.exhausted=false;}
}
function navFor(round,layout){if(!round.nav.has(layout.level))round.nav.set(layout.level,buildNavigation(layout));return round.nav.get(layout.level);}
export function canSee(layout,h,p,flashlight=false){
 const d=distance(h,p);if(d> (flashlight?20:13.5))return false;
 if(d>2&&Math.abs(angleDelta(h.yaw,heading(h,p)))>1.2)return false;
 if(zoneKey(layout,p.x,p.z)==='V')return false;
 return clearLine(layout,h,p,.045,false,false);
}
function canHear(layout,h,p,sprinting,crouched,distanceMoved){
 if(distanceMoved<.015)return false;
 const d=distance(h,p),range=sprinting?14:crouched?3:7.2;
 return d<range*(clearLine(layout,h,p,.04,true,false)?1:.63);
}
export function addHidingSpots(layout){
 // Existing lockers, storage cabinets and desk furniture provide hiding spots.
 // Choose an accessible side, avoiding sealed walls and neighboring objects.
 const spots=[];
 for(const p of layout.props.filter(p=>['locker','cabinet','desk','reception','workbench','medical','shelf'].includes(p.kind))){
  const faces=[{dx:0,dz:1,edge:p.d/2},{dx:0,dz:-1,edge:p.d/2},{dx:1,dz:0,edge:p.w/2},{dx:-1,dz:0,edge:p.w/2}];
  for(const f of faces){const x=p.x+f.dx*(f.edge+.40),z=p.z+f.dz*(f.edge+.40);
   if(blocked(layout,x,z,.28,true)||blocked(layout,x+f.dx*.55,z+f.dz*.55,.28,true))continue;
   const kind=['locker','cabinet'].includes(p.kind)?'locker':['desk','reception','workbench','medical'].includes(p.kind)?'under desk':'alcove';
   spots.push({id:'hide-'+spots.length,kind:'hide',style:kind,x,z,yaw:Math.atan2(-f.dx,-f.dz),level:layout.level,prop:p});break;
  }
 }
 layout.hidingSpots=spots;layout.interactables.push(...spots);return spots;
}
export function enterHiding(round,layout,p,spot,flashlight){
 if(round.phase!=='active'||round.hidden||spot?.kind!=='hide'||distance(p,spot)>2.45||blocked(layout,spot.x,spot.z,.28,true))return false;
 const h=round.hunter,seen=h.level===layout.level&&canSee(layout,h,p,flashlight);
 round.hidden={...spot,seen,entered:round.elapsed};Object.assign(p,{x:spot.x,z:spot.z,yaw:spot.yaw,pitch:0,vx:0,vz:0,eye:spot.style==='locker'?1.4:1.02,crouched:true});
 if(seen){h.memory={x:spot.x,z:spot.z};h.memoryTime=round.elapsed;h.state='search';h.target={x:spot.x,z:spot.z};h.wait=0;h.repath=0;say(round,'It saw where you hid. Find another route.');}
 else say(round,'Hidden. A to leave.',2);
 return true;
}
export function leaveHiding(round,p){if(!round.hidden)return false;round.hidden=null;p.vx=p.vz=0;return true;}
export function deployDecoy(round,layout,p){
 if(round.phase!=='active'||round.hidden||round.decoys<=0)return false;
 let pos={x:p.x,z:p.z};for(let i=.5;i<=6;i+=.25){const next={x:p.x-Math.sin(p.yaw)*i,z:p.z-Math.cos(p.yaw)*i};if(blocked(layout,next.x,next.z,.15,true))break;pos=next;}
 if(distance(pos,p)<.4)return false;round.decoys--;round.decoy={...pos,level:layout.level,expires:round.elapsed+7};say(round,'Noise emitter active',2);return true;
}
function random(round){round.seed=(Math.imul(round.seed,1664525)+1013904223)>>>0;return round.seed/4294967296;}
function patrolTarget(round,layout,h){
 const nav=navFor(round,layout),list=layout.cells.filter(c=>c.zone==='H'||['L','S','C','M','W','P','T','R','A'].includes(c.zone));
 const far=list.filter(c=>distance(c,h)>7);if(!far.length)return nearestNode(nav,h,4);
 const choice=far[Math.floor(random(round)*far.length)];
 return nearestNode(nav,choice,3)??choice;
}
function chooseTarget(round,h,state,target){if(h.state!==state)h.wait=0;h.state=state;h.target=target?{x:target.x,z:target.z}:null;h.repath=0;}
function moveHunter(round,layout,dt,p){
 const h=round.hunter;if(!h.target)return;
 const nav=navFor(round,layout),speed=h.state==='chase'?5.05:h.state==='investigate'?3.7:h.state==='search'?2.9:2.55;
 h.repath-=dt;if(h.repath<=0||!h.route.length){h.route=navigate(nav,h,h.target);h.repath=h.state==='chase'?.38:.85;}
 while(h.route.length&&distance(h,h.route[0])<.29)h.route.shift();
 const routeTarget=h.route[0]??null;if(!routeTarget){h.moving=0;return;}
 // The monster calls nearby bulkheads only when the planned direction
 // crosses them; closed doors provide a short but real escape window.
 for(const d of layout.doors){
  if(d.vent)continue;
  const near=distance(h,d)<1.25,along=d.axis==='x'?Math.abs(h.x-d.x):Math.abs(h.z-d.z);
  if(near&&along<d.width/2+.4&&d.open<.90){
   const a=d.axis==='x'?h.z-d.z:h.x-d.x,b=d.axis==='x'?routeTarget.z-d.z:routeTarget.x-d.x;
   if(a*b<=.08||distance(routeTarget,d)<.48){d.hunterWait=(d.hunterWait??0)+dt;if(d.hunterWait>.47)d.target=1;}
  }else d.hunterWait=0;
 }
 const dir=heading(h,routeTarget);h.yaw+=clamp(angleDelta(h.yaw,dir),-dt*7,dt*7);
 const n=distance(h,routeTarget),travel=Math.min(speed*dt,n),before={x:h.x,z:h.z};
 moveInFacility(layout,h,(routeTarget.x-h.x)/Math.max(.001,n)*travel,(routeTarget.z-h.z)/Math.max(.001,n)*travel,HUNTER_RADIUS);
 h.moving=distance(h,before)/Math.max(.001,dt);
 if(h.moving<.05){h.blockedTime+=dt;if(h.blockedTime>1.7){h.repath=0;h.blockedTime=0;}}else h.blockedTime=0;
}
function stepHunter(round,floors,p,playerLevel,dt,input){
 const h=round.hunter,layout=floors.get(h.level);if(!layout)return;
 if(h.level!==playerLevel){
  stepDoors(layout,h,dt);
  // A different-floor player buys time, not permanent immunity: the Warden
  // goes to the same lift, then arrives via its own transit cooldown.
  if(h.state!=='lift'){chooseTarget(round,h,'lift',{x:34,z:18});h.travel=0;h.travelTo=playerLevel;}
  h.travelTo=playerLevel;
  if(distance(h,{x:34,z:18})<1.0){h.moving=0;h.travel+=dt;if(h.travel>=5.5){const dest=floors.get(playerLevel);h.level=playerLevel;h.x=30.6;h.z=18;h.yaw=-Math.PI/2;const n=nearestNode(navFor(round,dest),h,4);if(n){h.x=n.x;h.z=n.z;}h.route=[];h.travel=0;h.memory=null;chooseTarget(round,h,'search',dest.elevator);say(round,'A lift arrives somewhere nearby.',3);}}else moveHunter(round,layout,dt,p);
  return;
 }
 if(h.state==='lift'){h.travel=0;chooseTarget(round,h,'patrol',patrolTarget(round,layout,h));}
 const hidden=!!round.hidden,visible=!hidden&&!input.transit&&canSee(layout,h,p,input.flashlight),heard=!hidden&&!input.transit&&canHear(layout,h,p,input.sprinting,p.crouched,input.distance||0);
 if(visible){
  h.memory={x:p.x,z:p.z};h.memoryTime=round.elapsed;
  if(h.state!=='chase'){chooseTarget(round,h,'chase',p);if(round.elapsed>4)say(round,'It has spotted you!',2);}
  else h.target={x:p.x,z:p.z};
 }else if(heard&&h.state!=='chase'){
  h.memory={x:p.x,z:p.z};h.memoryTime=round.elapsed;
  if(h.state!=='investigate'||distance(h.target??h,p)>1.5)chooseTarget(round,h,'investigate',p);
 }else if(round.decoy&&round.decoy.level===h.level&&distance(h,round.decoy)<17&&round.elapsed<round.decoy.expires&&h.state!=='chase'){
  if(h.state!=='investigate'||distance(h.target??h,round.decoy)>.3)chooseTarget(round,h,'investigate',round.decoy);
 }else if(h.state==='chase'&&!visible){
  if(round.elapsed-h.memoryTime>1.1||distance(h,h.target??h)<1.0){chooseTarget(round,h,'search',h.memory);h.wait=0;}
 }
 if(!h.target)chooseTarget(round,h,'patrol',patrolTarget(round,layout,h));
 if(h.target&&distance(h,h.target)<.7){
  if(h.state==='search'||h.state==='investigate'){
   h.wait+=dt;h.yaw+=dt*.8;h.moving=0;
   if(h.wait>2.6){h.wait=0;h.memory=null;chooseTarget(round,h,'patrol',patrolTarget(round,layout,h));}
  }else if(h.state==='patrol')chooseTarget(round,h,'patrol',patrolTarget(round,layout,h));
 }else moveHunter(round,layout,dt,p);
 if(round.elapsed<5||input.transit)return;
 if(!hidden&&zoneKey(layout,p.x,p.z)!=='V'&&distance(h,p)<.82&&clearLine(layout,h,p,.045,false,false)){
  round.phase='lost';say(round,'The Warden found you.',5);
 }else if(hidden&&h.level===playerLevel&&distance(h,round.hidden)<1.0){
  // Only a witnessed hiding place, or a search at recently heard location,
  // is checked. Hidden players are never visible through walls.
  if(round.hidden.seen||(h.state==='search'&&h.memory&&distance(h.memory,round.hidden)<2.0&&round.elapsed-h.memoryTime<9)){
   if(clearLine(layout,h,round.hidden,.05,false,false)){round.phase='lost';say(round,'Your hiding place was discovered.',5);}
  }
 }
}
export function stepRound(round,floors,p,level,dt,input={}){
 if(round.phase!=='active'||input.paused)return round;
 dt=clamp(dt,0,.25);round.elapsed=Math.min(ROUND_TIME,round.elapsed+dt);round.remaining=Math.max(0,ROUND_TIME-round.elapsed);
 if(round.remaining<=1e-6){round.remaining=0;round.phase='won';return round;}
 updateStamina(round,dt,!!input.sprinting,!!input.distance,!!round.hidden);
 if(round.decoy&&round.elapsed>=round.decoy.expires)round.decoy=null;
 if(round.elapsed>60&&round.lastAnnounce<1){round.lastAnnounce=1;say(round,'One minute remaining.',3);}
 if(round.elapsed>105&&round.lastAnnounce<2){round.lastAnnounce=2;say(round,'15 seconds remaining.',3);}
 stepHunter(round,floors,p,level,dt,input);
 return round;
}
