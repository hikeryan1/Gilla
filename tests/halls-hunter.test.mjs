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

test('V43 distant player is followed at walking speed, not sprinted toward or randomly patrolled',()=>{
 const h=createHunter(),player=p(25,-26),start=distance(h.pos,player);
 for(let i=0;i<600;i++){
  stepHunter(h,{dt:1/60,player});
  assert.equal(h.mode,'stalk');assert.equal(h.strategy,'stalk');
  assert(h.speed<=HUNTER.stalk+.001);assert.equal(h.jumpCount,0);assert.equal(h.climbCount,0);
  assert(h.world.floors[h.world.nav.level].clear(h.pos,.48));
 }
 assert(distance(h.pos,player)<start-10);
});
test('V43 running only starts within radius and immediately returns to walk when player escapes',()=>{
 const h=createHunter(),near=p(-19,0),far=p(25,0);
 for(let i=0;i<40;i++)stepHunter(h,{dt:1/60,player:near});
 assert.equal(h.mode,'chase');assert(h.speed>8);
 for(let i=0;i<120;i++){
  stepHunter(h,{dt:1/60,player:far,playerSpeed:15});
  assert.equal(h.mode,'stalk');assert(h.speed<=HUNTER.stalk+.001);assert.equal(h.strategy,'stalk');
 }
 assert.equal(h.lastSeen.x,far.x);assert(distance(h.pos,far)<distance(h.spawn,far));
 const reenter=p(h.pos.x+8,h.pos.z);
 stepHunter(h,{dt:1/60,player:reenter});assert.equal(h.mode,'chase');
});
test('V43 follows a player upstairs at a walk, no running through floors or on a distant stair',()=>{
 const h=createHunter(),player=p(25,27);
 let stairs=false,up=false;
 for(let i=0;i<4500&&!up;i++){
  stepHunter(h,{dt:1/60,player,playerLevel:1,playerBase:RISE});
  assert(h.speed<=HUNTER.stalk+.001||h.mode==='chase');
  if(h.world.nav.stair){stairs=true;assert(h.speed<=HUNTER.stalk+.001||h.mode==='chase');}
  if(h.world.nav.level===0&&!h.world.nav.stair)assert.equal(h.mode,'stalk');
  up=h.world.nav.level===1&&!h.world.nav.stair;
 }
 assert(stairs&&up);
});
