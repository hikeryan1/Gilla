// The Relay Station: original, non-graphic exploration/puzzle campaign.
// Grid, collisions, inventory and patrol behaviour are independent of rendering.
export const TILE=3;
export const MAP=[
 '###############',
 '#.....#.......#',
 '#.....#.......#',
 '#.............#',
 '###.#####.###.#',
 '#.....#.......#',
 '#.....#.......#',
 '#.....#.......#',
 '#.....#.......#',
 '#.....#.......#',
 '###.###.###.###',
 '#.............#',
 '#..#.......#..#',
 '#.............#',
 '###############'
];
export const SIDE=MAP.length;
export const cell=(c,r)=>({x:(c-(SIDE-1)/2)*TILE,z:(r-(SIDE-1)/2)*TILE});
export const tile=p=>({c:Math.floor(p.x/TILE+(SIDE-1)/2+.5),r:Math.floor(p.z/TILE+(SIDE-1)/2+.5)});
export const walkable=(c,r)=>MAP[r]?.[c]==='.';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const withY=(p,y=0)=>({...p,y});
export const SPAWN=Object.freeze(withY(cell(7,13)));
export const EXIT=Object.freeze({...cell(12,1),y:1.18,id:'exit',label:'Emergency exit'});
export const RELAYS=[
 {id:'amber',name:'Archive',color:'#e6a347',fuse:withY(cell(2,2),.88),socket:withY(cell(5,1),1.05),label:'A · Archive'},
 {id:'cyan',name:'Cooling',color:'#54d6d6',fuse:withY(cell(1,6),.88),socket:withY(cell(4,9),1.05),label:'B · Cooling'},
 {id:'violet',name:'Signal',color:'#b794ee',fuse:withY(cell(12,6),.88),socket:withY(cell(9,9),1.05),label:'C · Signal'}
];
const panelCell=cell(2,5);
export const CLIMB_PANEL={x:panelCell.x,z:panelCell.z-TILE/2+.13};
export const NOTES=[
 {id:'log1',...withY(cell(4,2),1.02),title:'Shift note 01',body:'A relay must match its own colored socket. The backup power cannot be cross-wired.'},
 {id:'log2',...withY(cell(11,7),1.04),title:'Shift note 02',body:'The station sentinel follows sound and light. A thrown signal beacon can draw it away.'},
 {id:'log3',x:CLIMB_PANEL.x,y:2.95,z:CLIMB_PANEL.z+.24,title:'Shift note 03',body:'The upper platform was meant as a maintenance overlook. The emergency door is in the north-east wing.'}
];
export const SUPPLIES=[
 {id:'supply1',...withY(cell(1,11),.82),label:'Arrival supply'},
 {id:'supply2',...withY(cell(5,7),.82),label:'Cooling supply'},
 {id:'supply3',...withY(cell(11,2),.82),label:'Exit gallery supply'}
];
export const PATROL=[cell(10,3),cell(9,7),cell(11,9),cell(11,11),cell(6,11),cell(3,8),cell(3,3)];
const SENTINEL_HOME=PATROL[0];
const dirs=[[0,-1],[1,0],[0,1],[-1,0]];
export function fits(p,radius=.29){
 for(const a of [-radius,0,radius])for(const b of [-radius,0,radius]){
  const q=tile({x:p.x+a,z:p.z+b});if(!walkable(q.c,q.r))return false;
 }
 return true;
}
// Sweep short steps, axis by axis, so a fast hop never tunnels through a wall.
export function resolveCollision(from,to,radius=.29){
 const p={x:from.x,z:from.z},dx=to.x-from.x,dz=to.z-from.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.13));
 for(let i=0;i<n;i++){
  const x={x:p.x+dx/n,z:p.z};if(fits(x,radius))p.x=x.x;
  const z={x:p.x,z:p.z+dz/n};if(fits(z,radius))p.z=z.z;
 }
 return {...p,y:to.y};
}
export function lineClear(a,b){
 const n=Math.max(1,Math.ceil(distance(a,b)/.16));
 for(let i=0;i<=n;i++){const q=tile({x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n});if(!walkable(q.c,q.r))return false;}
 return true;
}
export function pathBetween(a,b){
 const start=tile(a),goal=tile(b),key=(c,r)=>r*SIDE+c;
 if(!walkable(start.c,start.r)||!walkable(goal.c,goal.r))return [];
 const q=[start],seen=new Map([[key(start.c,start.r),null]]);
 for(let i=0;i<q.length;i++){
  const p=q[i];if(p.c===goal.c&&p.r===goal.r){const path=[];let curr=p;while(curr){path.push(cell(curr.c,curr.r));curr=seen.get(key(curr.c,curr.r));}return path.reverse();}
  for(const [dc,dr] of dirs){const c=p.c+dc,r=p.r+dr,k=key(c,r);if(walkable(c,r)&&!seen.has(k)){seen.set(k,p);q.push({c,r});}}
 }
 return [];
}
export function locationName(p){
 const {r,c}=tile(p);
 if(r>=11)return 'Arrival concourse';
 if(r<=3)return c<7?'Archive wing':'Exit gallery';
 if(c<7)return 'Cooling wing';
 return 'Signal wing';
}
const pedestals=RELAYS.flatMap(r=>[r.fuse,r.socket]);
// Keep the body out of the solid interactable consoles without constraining
// the sentinel's grid navigation or preventing a player from leaving a prop.
function playerCollision(from,to){
 const p={...from},dx=to.x-from.x,dz=to.z-from.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.11));
 const permitted=q=>fits(q)&&pedestals.every(o=>distance(q,o)>.57||distance(q,o)>distance(p,o)+.00001);
 for(let i=0;i<n;i++){
  const x={...p,x:p.x+dx/n};if(permitted(x))p.x=x.x;
  const z={...p,z:p.z+dz/n};if(permitted(z))p.z=z.z;
 }
 return {...p,y:to.y};
}
// Exact nearby tile wall contacts for virtual wrist anchoring. A plain
// wall supports recoil; the marked maintenance wall also supports climbing.
export function stationWallContact(s,hand,yaw){
 const p=s.pos,co=Math.cos(yaw),si=Math.sin(yaw),dx=co*hand.x+si*hand.z,dz=-si*hand.x+co*hand.z,y=clamp(p.y+hand.y,.20,3.25);
 if(Math.abs(p.x-CLIMB_PANEL.x)<.95&&p.z-CLIMB_PANEL.z>.16&&p.z-CLIMB_PANEL.z<1.38&&co>.45){
  return {type:'wall',climb:true,point:{x:clamp(p.x+dx,CLIMB_PANEL.x-1.08,CLIMB_PANEL.x+1.08),y,z:CLIMB_PANEL.z+.09},normal:{x:0,y:0,z:1}};
 }
 const l=Math.hypot(dx,dz);if(l<.15)return null;
 const length=Math.min(1.20,l+.19),dir={x:dx/l,z:dz/l},origin=tile(p);
 for(let d=.04;d<=length;d+=.035){
  const q={x:p.x+dir.x*d,z:p.z+dir.z*d};
  const cellAt=tile(q);if(walkable(cellAt.c,cellAt.r))continue;
  const previous={x:p.x+dir.x*Math.max(0,d-.115),z:p.z+dir.z*Math.max(0,d-.115)};
  const from=tile({x:p.x+dir.x*Math.max(0,d-.035),z:p.z+dir.z*Math.max(0,d-.035)});
  let nx=from.c-cellAt.c,nz=from.r-cellAt.r;
  if(!nx&&!nz){nx=origin.c-cellAt.c;nz=origin.r-cellAt.r;}
  if(nx&&nz){if(Math.abs(dir.x)>=Math.abs(dir.z))nz=0;else nx=0;}
  if(!nx&&!nz)continue;
  return {type:'wall',climb:false,point:{...previous,y},normal:{x:Math.sign(nx),y:0,z:Math.sign(nz)}};
 }
 return null;
}
export const relayEnvironment={
 surface(s,hand,yaw){
  const p=s.pos;
  if(!s.hop&&Math.abs(p.x-CLIMB_PANEL.x)<.95&&p.z-CLIMB_PANEL.z>.16&&p.z-CLIMB_PANEL.z<1.50&&Math.cos(yaw)>.45)return 'wall';
  return s.hop||p.y<.22?'floor':null;
 },
 wallContact:stationWallContact,
 resolveHand(from,to){return resolveCollision(from,to,.075);},
 resolve(from,to){return playerCollision(from,to);}
};
function makeEnemy(){return {pos:{...SENTINEL_HOME},mode:'dormant',target:null,path:[],pathAt:0,patrol:0,searchTime:0,heading:0};}
export function createRelayGame(difficulty='patrol'){
 return {status:'ready',difficulty,elapsed:0,relays:Object.fromEntries(RELAYS.map(r=>[r.id,false])),
  items:Object.fromEntries(RELAYS.map(r=>[r.id,{...r.fuse}])),
  carry:null,notes:[],supplies:[],noteOpen:null,checkpoint:{...SPAWN},enemy:makeEnemy(),alert:0,
  grace:0,lastHop:0,catches:0,beacons:2,beacon:null,event:null,eventSeq:0,visited:new Set(),completeAt:null};
}
export function say(s,kind,message){s.event={kind,message,id:++s.eventSeq};}
export function startRelay(s,difficulty=s.difficulty){
 Object.assign(s,createRelayGame(difficulty));s.status='playing';s.grace=12;
 say(s,'start','Find the three relay cells. Match each cell to its socket.');
}
export function powerCount(s){return Object.values(s.relays).filter(Boolean).length;}
export function setPaused(s,paused){if(s.status==='playing'||s.status==='paused')s.status=paused?'paused':'playing';}
function canReach(p,target,yaw,range=2.18){
 const d=distance(p,target);
 if(d>range||Math.abs((p.y??0)+1.10-(target.y??1.10))>1.10||!lineClear(p,target))return false;
 if(d<.85)return true;
 const dot=((target.x-p.x)*(-Math.sin(yaw))+(target.z-p.z)*(-Math.cos(yaw)))/d;
 return dot>-.15;
}
export function nearestAction(s,p,yaw=0){
 if(s.status!=='playing')return null;
 const actions=[];
 for(const r of RELAYS){
  const obj=s.items[r.id];
  if(!s.relays[r.id]&&obj&&canReach(p,obj,yaw))actions.push({kind:'pickup',id:r.id,label:s.carry?'Hands full · drop current cell':'Pick up '+r.name+' cell',dist:distance(p,obj),target:obj});
  if(!s.relays[r.id]&&canReach(p,r.socket,yaw))actions.push({kind:'socket',id:r.id,label:s.carry===r.id?'Install '+r.name+' cell':r.name+' socket · '+(s.carry?'wrong cell':'needs cell'),dist:distance(p,r.socket),target:r.socket});
 }
 for(const supply of SUPPLIES)if(!s.supplies.includes(supply.id)&&canReach(p,supply,yaw,1.9))actions.push({kind:'supply',id:supply.id,label:s.beacons<3?'Collect signal beacon':'Beacon pouch full',dist:distance(p,supply),target:supply});
 for(const n of NOTES)if(!s.notes.includes(n.id)&&canReach(p,n,yaw,1.8))actions.push({kind:'note',id:n.id,label:'Read '+n.title,dist:distance(p,n),target:n});
 if(!s.notes.includes('log3')&&distance(p,NOTES[2])<1.7&&p.y<.55)actions.push({kind:'climbhint',id:'log3',label:'Climb to reach the upper shift note',dist:distance(p,NOTES[2])+.3,target:NOTES[2]});
 if(canReach(p,EXIT,yaw,2.5))actions.push({kind:'exit',id:'exit',label:powerCount(s)===3?'Open emergency exit':'Exit locked · '+powerCount(s)+'/3 powered',dist:distance(p,EXIT),target:EXIT});
 actions.sort((a,b)=>a.dist-b.dist);
 return actions[0]??null;
}
export function interactRelay(s,p,yaw=0){
 const a=nearestAction(s,p,yaw);if(!a)return null;
 if(a.kind==='pickup'){
  if(s.carry){say(s,'hint','Drop your current cell before collecting another.');return a;}
  s.carry=a.id;s.items[a.id]=null;say(s,'pickup','Cell acquired · '+RELAYS.find(r=>r.id===a.id).name);return a;
 }
 if(a.kind==='socket'){
  if(s.carry!==a.id){say(s,'hint','That socket requires its matching cell.');return a;}
  s.carry=null;s.relays[a.id]=true;s.checkpoint={x:p.x,y:0,z:p.z};s.beacons=Math.min(3,s.beacons+1);
  s.grace=Math.max(s.grace,4);say(s,'power',powerCount(s)===3?'All relays online. Reach the emergency exit.':RELAYS.find(r=>r.id===a.id).name+' relay restored · '+powerCount(s)+'/3');return a;
 }
 if(a.kind==='supply'){
  if(s.beacons>=3){say(s,'hint','Beacon pouch is full.');return a;}
  s.beacons++;s.supplies.push(a.id);say(s,'pickup','Signal beacon collected.');return a;
 }
 if(a.kind==='note'){
  const n=NOTES.find(n=>n.id===a.id);s.notes.push(n.id);s.noteOpen={title:n.title,body:n.body};say(s,'note',n.title+' collected');return a;
 }
 if(a.kind==='exit'){
  if(powerCount(s)!==3){say(s,'hint','Restore all three relays first.');return a;}
  s.status='escaped';s.completeAt=s.elapsed;say(s,'win','Emergency exit opened. Signal restored.');return a;
 }
 say(s,'hint','Face the marked wall and use a small downward grip, or the touch climb control.');return a;
}
export function dropCell(s,p,yaw=0){
 if(!s.carry||s.status!=='playing')return false;
 const proposed={x:p.x-Math.sin(yaw)*.9,z:p.z-Math.cos(yaw)*.9,y:.29};
 const q=resolveCollision(p,proposed,.18);
 s.items[s.carry]={...q,y:.29};s.carry=null;say(s,'drop','Cell placed safely on the floor.');return true;
}
export function deployBeacon(s,p,yaw=0){
 if(s.status!=='playing'||s.beacons<=0)return false;
 const q=resolveCollision(p,{x:p.x-Math.sin(yaw)*2.2,z:p.z-Math.cos(yaw)*2.2,y:.18},.18);
 s.beacon={...q,y:.18,time:5.5,flight:0,from:{x:p.x,y:p.y+1,z:p.z}};s.beacons--;say(s,'beacon','Signal beacon deployed.');return true;
}
function follow(s,goal,dt,speed){
 const e=s.enemy;e.pathAt-=dt;
 if(!e.path.length||e.pathAt<=0||!e.target||distance(e.target,goal)>.95){
  e.path=pathBetween(e.pos,goal).slice(1);e.pathAt=.55;e.target={...goal};
 }
 let target=e.path[0]??goal;
 if(e.path.length&&distance(e.pos,target)<.23){e.path.shift();target=e.path[0]??goal;}
 const d=distance(e.pos,target);if(d<.02)return;
 const step=Math.min(speed*dt,d),x=(target.x-e.pos.x)/d,z=(target.z-e.pos.z)/d;
 const next=resolveCollision(e.pos,{x:e.pos.x+x*step,z:e.pos.z+z*step},.30);e.pos={x:next.x,z:next.z};
 e.heading=Math.atan2(-x,-z);
}
export function stepRelay(s,{player,dt=0,hopCount=0,flashlight=false}={}){
 if(s.status!=='playing'||!player)return null;dt=clamp(dt,0,.07);s.elapsed+=dt;s.grace=Math.max(0,s.grace-dt);
 const c=tile(player);s.visited.add(c.r*SIDE+c.c);
 if(s.beacon){s.beacon.flight=Math.min(1,(s.beacon.flight??1)+dt/.33);s.beacon.time-=dt;if(s.beacon.time<=0)s.beacon=null;}
 const changedHop=hopCount>s.lastHop;s.lastHop=hopCount;
 const e=s.enemy;
 if(s.difficulty==='explore'||(powerCount(s)===0&&s.elapsed<32)){e.mode='dormant';s.alert=0;return null;}
 if(e.mode==='dormant'){
  const far=[...PATROL].sort((a,b)=>distance(b,player)-distance(a,player))[0];e.pos={...far};e.patrol=PATROL.indexOf(far);e.mode='patrol';
  s.grace=Math.max(s.grace,3.5);say(s,'warning','Sentinel online. Watch the alert meter and use a beacon to divert it.');
 }
 const d=distance(player,e.pos),sees=d<(flashlight?9.5:6.0)&&lineClear(player,e.pos),heard=changedHop&&d<7.2;
 if(s.grace>0){
  e.mode='patrol';s.alert=0;
 }else if(s.beacon&&s.beacon.flight>=1){
  e.mode='investigate';e.searchTime=3.0;
 }else if(sees||heard){
  e.mode='search';e.target={x:player.x,z:player.z};e.searchTime=4.2;
 }else if(e.mode==='search'||e.mode==='investigate'){
  e.searchTime-=dt;if(e.searchTime<=0)e.mode='patrol';
 }else e.mode='patrol';
 if(e.mode==='search'){follow(s,e.target??player,dt,s.difficulty==='intense'?2.45:1.9);}
 else if(e.mode==='investigate'&&s.beacon&&s.beacon.flight>=1)follow(s,s.beacon,dt,2.0);
 else if(e.mode==='investigate'&&e.target)follow(s,e.target,dt,1.7);
 else{
  const goal=PATROL[e.patrol%PATROL.length];if(distance(e.pos,goal)<.7)e.patrol=(e.patrol+1)%PATROL.length;
  follow(s,PATROL[e.patrol],dt,s.difficulty==='intense'?1.6:1.20);
 }
 s.alert=s.grace>0?0:clamp((1-d/10)*.65+(e.mode==='search'?.36:0),0,1);
 if(s.grace===0&&d<.78&&lineClear(player,e.pos)){
  s.catches++;s.grace=10;s.enemy=makeEnemy();s.alert=0;dropCell(s,player);s.beacon=null;
  say(s,'reset','Sentinel located you. Returned to the last powered relay. Progress kept.');
  return {reset:{...s.checkpoint}};
 }
 return null;
}
export function timeLabel(seconds){const t=Math.max(0,Math.floor(seconds));return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');}
export function saveSnapshot(s){
 if(!['playing','paused'].includes(s.status))return null;
 return {version:1,difficulty:s.difficulty,elapsed:s.elapsed,catches:s.catches,relays:{...s.relays},
  items:Object.fromEntries(RELAYS.map(r=>[r.id,s.items[r.id]?{...s.items[r.id]}:null])),carry:s.carry,
  notes:[...s.notes],supplies:[...s.supplies],checkpoint:{...s.checkpoint},beacons:s.beacons};
}
export function restoreSnapshot(data){
 if(data?.version!==1||!['patrol','explore','intense'].includes(data.difficulty))return null;
 const s=createRelayGame(data.difficulty);s.status='playing';s.grace=12;
 s.elapsed=clamp(Number(data.elapsed)||0,0,86400);s.catches=clamp(Math.floor(Number(data.catches)||0),0,999);s.beacons=clamp(Math.floor(Number(data.beacons)||0),0,3);
 const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&fits(p,.20);
 s.checkpoint=valid(data.checkpoint)?{x:data.checkpoint.x,y:0,z:data.checkpoint.z}:{...SPAWN};
 for(const r of RELAYS){
  s.relays[r.id]=data.relays?.[r.id]===true;
  const p=data.items?.[r.id];
  s.items[r.id]=s.relays[r.id]?null:valid(p)?{x:p.x,y:clamp(Number(p.y)||.29,.18,1.25),z:p.z}:{...r.fuse};
 }
 if(RELAYS.some(r=>r.id===data.carry&&!s.relays[r.id])){s.carry=data.carry;s.items[s.carry]=null;}
 s.notes=NOTES.map(n=>n.id).filter(id=>Array.isArray(data.notes)&&data.notes.includes(id));
 s.supplies=SUPPLIES.map(n=>n.id).filter(id=>Array.isArray(data.supplies)&&data.supplies.includes(id));
 say(s,'start','Checkpoint restored · '+powerCount(s)+'/3 relays online.');return s;
}
