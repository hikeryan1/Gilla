import {BOT_RADIUS,HUNTER_RADIUS,PLAYER_RADIUS} from './escape-maze-core.js';
export const ROUND_SECONDS=120;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clone=p=>({x:p.x,y:p.y??0,z:p.z});
const agent=(id,p,r)=>({id,pos:clone(p),radius:r,yaw:0,speed:0,goal:null,nextPlan:0,waypoint:null,goalCell:null,route:[],stunnedUntil:0,mode:'idle',wave:0});
function botsAt(maze,spawn){
 const c=maze.center(maze.spawnCell),offsets=[[-.83,.62],[.83,.62],[-.78,-.72],[.78,-.72], [0,1.02]];
 return offsets.map(([x,z],i)=>agent('bot-'+i,{x:c.x+x,y:0,z:c.z+z},BOT_RADIUS));
}
export function createEscapeRound(maze){
 const spawn=maze.center(maze.spawnCell),hunter=agent('hunter',maze.center(maze.hunterCell),HUNTER_RADIUS);
 const first=maze.center(maze.adjacent(maze.spawnCell,PLAYER_RADIUS)[0]??maze.spawnCell),spawnYaw=Math.atan2(spawn.x-first.x,spawn.z-first.z);
 return {phase:'ready',elapsed:0,remaining:ROUND_SECONDS,captures:0,disabled:{left:false,right:false},freezeUntil:0,safeUntil:0,bots:botsAt(maze,spawn),hunter,alert:'Ready',lastSeen:null,lastSeenAt:-Infinity,nextHunterPlan:0,patrol:null,spawn,spawnYaw,event:null,eventUntil:0};
}
export function restartEscapeRound(s,maze){Object.assign(s,createEscapeRound(maze));s.phase='running';s.alert='Find an escape route';}
export const escapeSpeedFactor=s=>s.captures===0?1:s.captures===1?.78:.60;
export const canEscapeMove=s=>s.phase==='running'&&s.elapsed>=s.freezeUntil;
const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
function setGoal(a,maze,target){
 const goalCell=maze.cellOf(target),current=maze.cellOf(a.pos);
 a.goal=clone(target);
 if(a.goalCell===goalCell&&a.route.length)return;
 a.goalCell=goalCell;a.route=maze.path(current,goalCell,a.radius);a.waypoint=null;
}
function steer(a,maze,dt,speed){
 if(!a.goal||speed<=0){a.speed=0;return;}
 const cell=maze.cellOf(a.pos);
 if(!a.waypoint||dist(a.pos,a.waypoint)<.20){
  a.waypoint=null;
  while(a.route.length>1&&a.route[0]!==cell)a.route.shift();
  if(a.route[0]!==cell||a.route.length===1&&cell!==a.goalCell)a.route=maze.path(cell,a.goalCell,a.radius);
  if(a.route.length>1){
   const c=maze.center(cell),n=maze.center(a.route[1]);a.waypoint={x:c.x+(n.x-c.x)*.67,z:c.z+(n.z-c.z)*.67,y:0};
  }else a.waypoint=maze.line(a.pos,a.goal,a.radius)?a.goal:maze.center(cell);
 }
 let dx=a.waypoint.x-a.pos.x,dz=a.waypoint.z-a.pos.z,d=Math.hypot(dx,dz);
 if(d<.045){a.waypoint=null;a.speed=0;return;}
 const desired=Math.atan2(dx,dz),delta=turn(a.yaw,desired);a.yaw+=clamp(delta,-dt*13,dt*13);
 const move=Math.min(d,speed*dt),wanted={x:a.pos.x+dx/d*move,z:a.pos.z+dz/d*move,y:0},old=a.pos;
 a.pos=maze.resolve(old,wanted,a.radius);a.speed=dist(old,a.pos)/Math.max(dt,.001);a.wave+=a.speed*dt*4;
 if(a.speed<speed*.12&&d>.23){a.waypoint=maze.center(cell);if(dist(a.pos,a.waypoint)<.10){a.route=maze.path(cell,a.goalCell,a.radius);a.waypoint=null;}}
}
function planBot(b,s,maze,player){
 const hunter=s.hunter,cell=maze.cellOf(b.pos),near=dist(b.pos,hunter.pos)<9.5,possible=maze.distances(cell,BOT_RADIUS),danger=maze.distances(maze.cellOf(hunter.pos),HUNTER_RADIUS);
 if(near){
  let best=cell,bestScore=-Infinity;
  for(let i=0;i<maze.count;i++){const d=possible[i];if(d<2||d>5)continue;const score=danger[i]*1.3-d*.30+maze.random()*.65;if(score>bestScore){bestScore=score;best=i;}}
  setGoal(b,maze,maze.center(best));b.mode='fleeing';
 }else{
  const pcell=maze.cellOf(player),d=dist(b.pos,player);
  if(d>3.3){setGoal(b,maze,maze.center(pcell));b.mode='regrouping';}
  else{const options=maze.adjacent(pcell,BOT_RADIUS);const p=options[(Number(b.id.split('-')[1])+Math.floor(s.elapsed/3))%options.length]??pcell;setGoal(b,maze,maze.center(p));b.mode='nearby';}
 }
}
function planHunter(s,maze,player,playerSpeed){
 const h=s.hunter,visible=[];
 if(s.elapsed>=s.safeUntil&&dist(h.pos,player)<12&&maze.line(h.pos,player,.07))visible.push({id:'player',pos:player,score:dist(h.pos,player)-2.2});
 for(const b of s.bots)if(s.elapsed>=b.stunnedUntil&&dist(h.pos,b.pos)<10&&maze.line(h.pos,b.pos,.07))visible.push({id:b.id,pos:b.pos,score:dist(h.pos,b.pos)+.3});
 visible.sort((a,b)=>a.score-b.score);
 if(s.elapsed<s.safeUntil){
  const d=maze.distances(maze.cellOf(player),HUNTER_RADIUS),opts=maze.distances(maze.cellOf(h.pos),HUNTER_RADIUS);
  let best=maze.cellOf(h.pos),score=-Infinity;
  for(let i=0;i<maze.count;i++)if(opts[i]>=2&&opts[i]<=4&&d[i]>score){best=i;score=d[i];}
  setGoal(h,maze,maze.center(best));h.mode='retreating';s.alert='Break line of sight';return;
 }
 if(visible.length){const target=visible[0];s.lastSeen=clone(target.pos);s.lastSeenAt=s.elapsed;setGoal(h,maze,target.pos);h.mode='chasing';s.alert=target.id==='player'?'RUN — it sees you':'It is chasing the group';return;}
 if(playerSpeed>1.2&&dist(h.pos,player)<11){s.lastSeen=maze.center(maze.cellOf(player));s.lastSeenAt=s.elapsed;}
 if(s.lastSeen&&s.elapsed-s.lastSeenAt<5.5){setGoal(h,maze,s.lastSeen);h.mode='searching';s.alert='It heard something';return;}
 if(s.patrol===null||dist(h.pos,maze.center(s.patrol))<.65||s.elapsed%12<.25){
  const possible=maze.distances(maze.cellOf(h.pos),HUNTER_RADIUS),target=maze.distances(maze.cellOf(player),HUNTER_RADIUS);
  const choices=[];for(let i=0;i<maze.count;i++)if(possible[i]>=3&&possible[i]<=7)choices.push(i);
  choices.sort((a,b)=>target[a]-target[b]);const best=choices.slice(0,Math.min(6,choices.length));s.patrol=best[Math.floor(maze.random()*best.length)]??maze.cellOf(h.pos);
 }
 setGoal(h,maze,maze.center(s.patrol));h.mode='patrolling';s.alert=dist(h.pos,player)<5?'Something is close':'Stay out of sight';
}
export function stepEscapeRound(s,maze,{dt=0,player=s.spawn,playerSpeed=0,active=true}={}){
 if(s.phase!=='running'||!active)return s;
 dt=clamp(dt,0,.1);s.elapsed=Math.min(ROUND_SECONDS,s.elapsed+dt);s.remaining=Math.max(0,ROUND_SECONDS-s.elapsed);
 if(s.remaining<=.00001){s.remaining=0;s.phase='won';s.alert='You survived';return s;}
 for(const b of s.bots){
  if(s.elapsed<b.stunnedUntil){b.mode='stunned';b.speed=0;continue;}
  if(s.elapsed>=b.nextPlan){planBot(b,s,maze,player);b.nextPlan=s.elapsed+.65+maze.random()*.28;}
  steer(b,maze,dt,b.mode==='fleeing'?4.05:2.65);
 }
 const h=s.hunter;
 if(s.elapsed<3.2){h.mode='waiting';s.alert='Head start — find a route';return s;}
 if(s.elapsed>=s.nextHunterPlan){planHunter(s,maze,player,playerSpeed);s.nextHunterPlan=s.elapsed+.22;}
 const speed=h.mode==='chasing'?6.15:h.mode==='searching'?4.85:h.mode==='retreating'?3.3:3.85;
 steer(h,maze,dt,speed);
 if(s.elapsed>=s.safeUntil&&dist(h.pos,player)<.94&&maze.line(h.pos,player,.07)){
  s.captures++;s.freezeUntil=s.elapsed+.78;s.safeUntil=s.elapsed+5.5;s.nextHunterPlan=0;h.mode='retreating';s.eventUntil=s.elapsed+2.2;
  if(s.captures===1){s.disabled.left=true;s.event='Left hand shadow-locked · speed reduced';}
  else if(s.captures===2){s.disabled.right=true;s.event='Both hands shadow-locked · speed reduced';}
  else{s.phase='lost';s.event='Caught — round over';s.alert='Caught';return s;}
  s.alert=s.event;
 }else if(h.mode==='chasing'&&s.elapsed>=s.safeUntil){
  for(const b of s.bots)if(s.elapsed>=b.stunnedUntil&&dist(h.pos,b.pos)<.82&&maze.line(h.pos,b.pos,.06)){b.stunnedUntil=s.elapsed+2.3;b.goal=null;h.goal=null;s.nextHunterPlan=0;break;}
 }
 return s;
}
