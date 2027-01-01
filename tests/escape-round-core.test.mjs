import test from 'node:test';
import assert from 'node:assert/strict';
import {createMaze,HUNTER_RADIUS,BOT_RADIUS} from '../escape-maze-core.js';
import {createEscapeRound,restartEscapeRound,stepEscapeRound,canEscapeMove,escapeSpeedFactor} from '../escape-round-core.js';
function boot(){const m=createMaze(),s=createEscapeRound(m);restartEscapeRound(s,m);return{m,s};}
test('ready round is static and five friendly bots spawn near the player',()=>{
 const m=createMaze(),s=createEscapeRound(m);assert.equal(s.bots.length,5);
 assert.ok(s.bots.every(b=>Math.hypot(b.pos.x-s.spawn.x,b.pos.z-s.spawn.z)<1.5));
 stepEscapeRound(s,m,{dt:.1});assert.equal(s.elapsed,0);assert.equal(canEscapeMove(s),false);
});
test('hunter and bots navigate without penetrating maze walls; stationary player can be caught',()=>{
 const {m,s}=boot();let max=0;
 for(let i=0;i<3600&&s.phase==='running';i++){
  stepEscapeRound(s,m,{dt:1/60,player:s.spawn});
  assert.ok(m.clear(s.hunter.pos,HUNTER_RADIUS));for(const b of s.bots)assert.ok(m.clear(b.pos,BOT_RADIUS));
  max=Math.max(max,s.hunter.speed);
 }
 assert.ok(max>4.5);assert.ok(s.captures>=1);
});
test('captures progressively shadow-lock intact hand controls, slow movement and end after the third',()=>{
 const {m,s}=boot(),player={...s.spawn};
 s.elapsed=5;s.hunter.pos={...player};
 stepEscapeRound(s,m,{dt:.016,player});
 assert.equal(s.captures,1);assert.equal(s.disabled.left,true);assert.equal(s.disabled.right,false);assert.ok(!canEscapeMove(s));assert.equal(escapeSpeedFactor(s),.78);
 s.hunter.pos={...player};stepEscapeRound(s,m,{dt:.05,player});assert.equal(s.captures,1);
 s.elapsed=s.safeUntil+.1;s.hunter.pos={...player};stepEscapeRound(s,m,{dt:.016,player});
 assert.equal(s.captures,2);assert.equal(s.disabled.right,true);assert.equal(escapeSpeedFactor(s),.60);
 s.elapsed=s.safeUntil+.1;s.hunter.pos={...player};stepEscapeRound(s,m,{dt:.016,player});assert.equal(s.phase,'lost');assert.equal(s.captures,3);
});
test('survival wins exactly at 120 active seconds and pausing does not spend time',()=>{
 const {m,s}=boot();s.elapsed=119.9;stepEscapeRound(s,m,{dt:.1,player:s.spawn,active:false});assert.equal(s.elapsed,119.9);
 stepEscapeRound(s,m,{dt:.1,player:s.spawn});assert.equal(s.phase,'won');assert.equal(s.remaining,0);
 restartEscapeRound(s,m);assert.equal(s.captures,0);assert.equal(s.remaining,120);assert.equal(s.phase,'running');
});
