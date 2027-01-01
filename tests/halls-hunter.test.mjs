import test from 'node:test';import assert from 'node:assert/strict';
import {createHunter,stepHunter,resetHunter,createHunterGrid,planHunterJump,hunterWall,HUNTER} from '../halls-hunter-core.js';
import {createWideHalls,STAIRS,RISE} from '../wide-halls-core.js';
const p=(x,z,y=0)=>({x,y,z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
test('hunter route is clear of map walls and solid furniture on both floors',()=>{
 const w=createWideHalls();
 for(const f of w.floors){
  const g=createHunterGrid(f),a=p(-30.5,0),b=p(25,-26),route=g.route(a,b);
  assert(route.length>1);let pos=a;
  for(const q of route){assert(f.line(pos,q,.48));pos=q;}assert(distance(pos,b)<.01);
  for(const s of STAIRS){const sign=Math.sign(s.z1-s.z0),q=p(s.x,f.level?s.z1+sign*1.1:s.z0-sign*1.1);assert(g.route(a,q).length,'stairs '+s.id);}
 }
});
test('hunter patrol crosses each floor and returns using real stair surface',()=>{
 const h=createHunter(),visited=new Set(),bases=[],player=p(200,200);
 for(let i=0;i<27000;i++){stepHunter(h,{dt:1/60,player,playerLevel:0});if(h.world.nav.stair)visited.add(h.world.nav.stair.id);bases.push(h.world.nav.base);if(!h.world.nav.stair)assert(h.world.floors[h.world.nav.level].solidClear(h.pos,.48));}
 assert(bases.some(b=>b>2&&b<4));assert(bases.some(b=>b===RISE));assert.equal(visited.size,2);assert(bases.slice(12000).some(b=>b===0));
});
test('clear line of sight triggers chase, movement and non-graphic caught state',()=>{
 const h=createHunter({spawn:p(-30.5,0)}),player=p(-20,0);let seen=false;
 for(let i=0;i<420;i++){stepHunter(h,{dt:1/60,player,playerLevel:0});seen||=h.mode==='chase';if(h.caught)break;}
 assert(seen);assert(h.caught);assert(distance(h.pos,player)<.82);const last={...h.pos};
 stepHunter(h,{dt:.05,player,active:true});assert.deepEqual(h.pos,last);
 resetHunter(h);assert(!h.caught);assert.equal(h.world.nav.base,0);assert.deepEqual(h.pos,h.spawn);
});
test('pausing stops AI, and elevated player cannot be caught through ceiling',()=>{
 const h=createHunter(),start={...h.pos};
 for(let i=0;i<60;i++)stepHunter(h,{dt:1/60,player:h.pos,active:false});assert.deepEqual(h.pos,start);assert.equal(h.elapsed,0);
 for(let i=0;i<360;i++)stepHunter(h,{dt:1/60,player:p(h.pos.x,h.pos.z),playerLevel:1,playerBase:RISE});
 assert.equal(h.caught,false);assert.notEqual(h.mode,'chase');
});
test('fast chase uses predictive interception and tight turning without wall passage',()=>{
 const h=createHunter({spawn:p(-30.5,0)}),speeds=[],strategies=new Set();let last={...h.pos};
 for(let i=0;i<180;i++){const player=p(-18+i*.075,0);stepHunter(h,{dt:1/60,player,playerSpeed:4.5});speeds.push(h.speed);strategies.add(h.strategy);
  assert(h.world.floors[0].airClear(h.pos,.48,h.pos.y,2.25));assert(distance(h.pos,last)<.24);last={...h.pos};}
 assert(Math.max(...speeds)>8.2);assert(strategies.has('intercept'));assert(!h.caught||h.elapsed>=3);
});
test('verified vault clears a bench but never a full-height wall or stair shaft',()=>{
 const w=createWideHalls(),f=w.floors[0],a=p(11.4,-53.6),b=p(11.4,-48);assert(!f.line(a,b,.48));
 assert(planHunterJump(f,a,b,{height:2.38}));assert(!planHunterJump(f,p(-57.2,0),p(-59,0)));assert(!planHunterJump(f,p(STAIRS[0].x,STAIRS[0].z0-1),p(STAIRS[0].x,STAIRS[0].z0+4)));
 const h=createHunter({spawn:a});let peak=0,vault=false;
 for(let i=0;i<100;i++){stepHunter(h,{dt:1/60,player:b,playerSpeed:6});peak=Math.max(peak,h.pos.y);vault||=h.strategy==='vault';assert(f.airClear(h.pos,.48,h.pos.y,2.25));}
 assert(vault);assert(peak>2);assert(h.jumpCount>=1);
});
test('hunter climbs to elevated wall player, remains outside wall and drops when player leaves',()=>{
 const h=createHunter({spawn:p(-27,-55)}),player=p(-27,-57.2,2.7),f=h.world.floors[0];assert(hunterWall(f,player));let peak=0;
 for(let i=0;i<100;i++){stepHunter(h,{dt:1/60,player});peak=Math.max(peak,h.pos.y);assert(f.clear(h.pos,.48));assert.equal(h.world.nav.level,0);}
 assert(h.climbCount>=1);assert(peak>2.5);assert.equal(h.motion,'climb');
 for(let i=0;i<120;i++)stepHunter(h,{dt:1/60,player:p(-27,-54,0)});assert(h.pos.y<.01||h.motion==='jump');
});


test('V44 a hidden player within the radius is not detected through walls',()=>{
 const h=createHunter(),f=h.world.floors[0];
 const player=h.grids[0].cells.find(q=>f.clear(q,.48)&&distance(h.pos,q)>4&&distance(h.pos,q)<12&&!f.sight({...h.pos,y:1.75},{...q,y:1.36}));
 assert(player,'should have a nearby occluded hall');h.yaw=Math.atan2(-(player.x-h.pos.x),-(player.z-h.pos.z));
 stepHunter(h,{dt:1/60,player,playerSpeed:0});
 assert.equal(h.mode,'patrol');assert.equal(h.lastSeen,null);assert.equal(h.investigation,null);
});
test('V44 a quiet player behind the hunter is not noticed until the hunter actually looks',()=>{
 const h=createHunter({spawn:p(-30.5,0)}),player=p(-20,0);h.yaw=Math.PI/2;
 stepHunter(h,{dt:1/60,player,playerSpeed:0});assert.equal(h.mode,'patrol');assert.equal(h.lastSeen,null);
 h.yaw=-Math.PI/2;stepHunter(h,{dt:1/60,player,playerSpeed:0});assert.equal(h.mode,'chase');assert.equal(h.lastSeen.x,player.x);
});
test('V44 losing sight freezes the known position, searches passages, scans and eventually returns to patrol',()=>{
 const h=createHunter(),seen=p(-20,0),hidden=p(25,27);
 for(let i=0;i<30;i++)stepHunter(h,{dt:1/60,player:seen});
 assert.equal(h.mode,'chase');const remembered={...h.lastSeen};
 stepHunter(h,{dt:1/60,player:hidden});
 assert.equal(h.mode,'investigate');assert.deepEqual(h.lastSeen,remembered);assert.equal(h.investigation.target.x,remembered.x);assert(h.speed<=HUNTER.investigate+.001);
 let searching=false,scanning=false,patrol=false;const points=new Set();
 for(let i=0;i<2600;i++){
  stepHunter(h,{dt:1/60,player:hidden,playerSpeed:0});
  if(h.mode==='investigate'||h.mode==='search')assert.deepEqual(h.lastSeen,remembered);
  if(h.mode==='search'){searching=true;assert(h.searchPlan.points.length>=2);points.add(h.searchPlan.index);scanning||=h.strategy==='look-around';}
  assert.notEqual(h.mode,'chase');
  assert(h.world.floors[h.world.nav.level].clear(h.pos,.48)||h.world.nav.stair);
  if(searching&&h.mode==='patrol'){patrol=true;break;}
 }
 assert(searching&&scanning&&patrol);assert(points.size>=2);assert.equal(h.lastSeen,null);
});
test('V44 noise outside the sight radius prompts a walking investigation of a region, not exact tracking',()=>{
 const h=createHunter(),player=p(-13.2,.2);assert(distance(h.pos,player)>HUNTER.detectionRadius);
 stepHunter(h,{dt:1/60,player,playerSpeed:0});assert.equal(h.mode,'patrol');
 stepHunter(h,{dt:1/60,player,playerSpeed:12});
 assert.equal(h.mode,'investigate');assert.equal(h.investigation.reason,'sound');assert.equal(h.lastSeen,null);
 const target={...h.investigation.target};assert(distance(target,player)>0&&distance(target,player)<5);
 for(let i=0;i<60;i++){stepHunter(h,{dt:1/60,player:p(20,25),playerSpeed:0});assert.deepEqual(h.investigation.target,target);assert(h.speed<=HUNTER.investigate+.001);}
});
test('V44 seeing the player again interrupts search, and a different floor never provides exact position',()=>{
 const h=createHunter(),seen=p(-20,0);
 for(let i=0;i<20;i++)stepHunter(h,{dt:1/60,player:seen});
 stepHunter(h,{dt:1/60,player:p(25,27),playerLevel:1,playerBase:RISE});
 assert.equal(h.mode,'investigate');assert.equal(h.lastSeen.level,0);
 const f=h.world.floors[0],visible=h.grids[0].cells.find(q=>f.clear(q,.48)&&distance(h.pos,q)>5&&distance(h.pos,q)<10&&f.sight({...h.pos,y:1.75},{...q,y:1.36}));
 assert(visible);h.yaw=Math.atan2(-(visible.x-h.pos.x),-(visible.z-h.pos.z));
 stepHunter(h,{dt:1/60,player:visible});assert.equal(h.mode,'chase');assert.equal(h.investigation,null);assert.deepEqual(h.lastSeen,{...visible,level:0});
});
