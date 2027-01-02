import test from 'node:test';
import assert from 'node:assert/strict';
import {createHunter,stepHunter} from '../halls-hunter-core.js';
import {createMind} from '../hunter-mind-core.js';

test('the mind runs through sighting, losing and giving up without leaving the map',()=>{
 let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const h=createHunter(),mind=createMind(random),modes=new Set();
 for(let i=0;i<9000;i++){
  const player=i<120?{x:-20,y:0,z:0}:{x:25,y:0,z:27};
  mind.step(h,{dt:1/60,player},stepHunter);modes.add(h.mode);
  assert(h.world.floors[h.world.nav.level].clear(h.pos,.48)||h.world.nav.stair||h.jump);
 }
 assert(mind.memory.length>0);assert(modes.has('chase')&&modes.has('investigate'));
});

// The browser calls mind.step with no third argument; the default engine must run.
test('browser-style call advances normally without an explicit callback',()=>{
 const h=createHunter(),mind=createMind(()=>.5),before=h.elapsed;
 for(let i=0;i<300;i++)mind.step(h,{dt:1/60,player:{x:25,y:0,z:27},playerLevel:0,playerBase:0,playerSpeed:0,active:true});
 assert(h.elapsed>before);assert(Number.isFinite(h.pos.x)&&Number.isFinite(h.pos.z));
});
test('missing or invalid callback uses the normal hunter step, explicit callback remains supported',()=>{
 const h=createHunter(),mind=createMind(()=>.5);mind.step(h,{dt:1/60,player:{x:25,y:0,z:27}},null);
 let called=0;mind.step(h,{dt:1/60,player:{x:25,y:0,z:27}},(actor,args)=>{called++;return stepHunter(actor,args);});
 assert.equal(called,1);
});
