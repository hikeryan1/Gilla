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

import {motionTimeline} from '../relay-frame-core.js';
test('buffered camera frames survive a slow graphics frame in chronological order',()=>{
 const a={left:{t:40}},b={left:{t:67}},c={left:{t:100}};
 const samples=[{at:100,tracks:c},{at:40,tracks:a},{at:67,tracks:b},{at:-100,tracks:null},{at:67,tracks:b}];
 const result=motionTimeline(120,.12,samples,null,c);
 assert.deepEqual(result.filter(x=>x.capture).map(x=>x.at),[40,67,100]);
 assert.ok(Math.abs(result.reduce((n,x)=>n+x.dt,0)-.12)<1e-9);
 assert.ok(result.every(x=>x.dt<=.03500001));
 const between=result.filter(x=>!x.capture&&x.at>40&&x.at<=67);assert.ok(between.length&&between.every(x=>x.tracks===a));
});
test('a quick camera stroke and recovery between draw frames still contributes a push',()=>{
 const s=createRoomState(),track=(t,y)=>({visible:true,x:.4,y,area:.01,t}),trigger={left:true,available:{left:true}};
 const samples=[{at:10,tracks:{left:track(10,.35)}},{at:43,tracks:{left:track(43,.42)}},{at:76,tracks:{left:track(76,.35)}}];
 for(const f of motionTimeline(100,.10,samples,null,samples.at(-1).tracks))roomStep(s,{...f,tracks:f.tracks??{},trigger,neutral:{left:.01},facing:'environment'});
 assert.equal(s.hopCount,1);assert.ok(s.travel>0);assert.ok(s.pos.y>0);
});

test('delayed real 10 FPS tag captures produce a short virtual push in the main game',()=>{
 const s=createRoomState();Object.assign(s.pos,SPAWN);
 const trigger={left:true,right:false,available:{left:true,right:true}};
 const samples=[0,100,200,300,400,500].map((t,i)=>({at:t,tracks:{left:{t,visible:true,tagId:0,x:.4,y:.35,area:.01,motionX:.4,motionY:[.35,.362,.375,.375,.35,.35][i],captureHeld:true}},trigger}));
 let current=null,previous=null;
 for(let t=16;t<=650;t+=16){
  const ready=samples.filter(x=>x.at+85<=t&&x.at+85>t-16);
  if(ready.length)current=ready.at(-1).tracks;
  for(const f of motionTimeline(t,.016,ready,previous,current)){
   roomStep(s,{...f,tracks:f.tracks??{},trigger,neutral:{left:.01},facing:'environment',environment:relayEnvironment,sensitivity:1.65});
  }
  previous=current;
 }
 assert.equal(s.hopCount,1);assert.ok(s.travel>.15);assert.ok(s.pos.z<SPAWN.z);
});
