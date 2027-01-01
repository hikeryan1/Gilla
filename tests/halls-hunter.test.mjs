import test from 'node:test';import assert from 'node:assert/strict';
import {createHunter,stepHunter,resetHunter,createHunterGrid} from '../halls-hunter-core.js';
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
 const h=createHunter(),visited=new Set(),bases=[],player=p(0,0,4);
 for(let i=0;i<27000;i++){stepHunter(h,{dt:1/60,player,playerLevel:0});if(h.world.nav.stair)visited.add(h.world.nav.stair.id);bases.push(h.world.nav.base);if(!h.world.nav.stair)assert(h.world.floors[h.world.nav.level].solidClear(h.pos,.48));}
 assert(bases.some(b=>b>2&&b<4));assert(bases.some(b=>b===RISE));assert.equal(visited.size,2);assert(bases.slice(-2000).some(b=>b===0));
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
