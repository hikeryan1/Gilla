import test from 'node:test';
import assert from 'node:assert/strict';
import {frameTiming} from '../relay-frame-core.js';
import {createRoomState,roomStep} from '../joy-room-core.js';
import {SPAWN,relayEnvironment,createRelayGame,startRelay,stepRelay} from '../relay-core.js';
test('slow draw frames retain elapsed simulation time with bounded integration steps',()=>{
 const f=frameTiming(200,0);assert.equal(f.raw,.2);assert.equal(f.dt,.2);assert.ok(f.steps.every(x=>x<=.045));assert.ok(Math.abs(f.steps.reduce((a,b)=>a+b,0)-.2)<1e-10);
});
test('a suspended tab does not catch up by teleporting or replaying minutes of motion',()=>{
 const f=frameTiming(300000,0);assert.equal(f.dt,.25);assert.ok(f.steps.length<8);
});
function run(fps){
 const s=createRoomState(),g=createRelayGame('explore');Object.assign(s.pos,SPAWN);startRelay(g,'explore');
 for(let i=1;i<=fps*2;i++){
  const at=i*1000/fps,f=frameTiming(at,(i-1)*1000/fps);
  for(const dt of f.steps){roomStep(s,{at,dt,allow:false,assistAllowed:true,assist:i<=fps?{yaw:0}:null,environment:relayEnvironment});stepRelay(g,{player:s.pos,dt,hopCount:s.hopCount});}
 }
 return {distance:s.travel,elapsed:g.elapsed,hops:s.hopCount};
}
test('10 FPS and 60 FPS simulations have almost identical elapsed time and bounded hop travel',()=>{
 const a=run(10),b=run(60);assert.ok(Math.abs(a.elapsed-b.elapsed)<1e-8);assert.ok(Math.abs(a.distance-b.distance)<1.6);assert.ok(Math.abs(a.hops-b.hops)<=1);
});
