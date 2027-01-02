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
