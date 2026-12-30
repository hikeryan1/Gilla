import test from 'node:test';
import assert from 'node:assert/strict';
import {createStableArm,armGoal,smoothArmWrist,solveStableArm,continuousDirections,ARM_LENGTHS} from '../stable-arm-core.js';
const v=(x,y,z)=>({x,y,z}),d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
test('a straight observed arm stays almost straight even with short/noisy estimated hand depth',()=>{
 const shoulder=v(-.2,-.3,.1),state=createStableArm(),dirs={upper:v(0,0,-1),lower:v(0,0,-1)};
 const goal=armGoal(shoulder,v(-.37,-.43,-1.1),v(-.37,-.43,-1.6),dirs,1,-1);
 const target=smoothArmWrist(state,shoulder,goal.target,1/60),rig=solveStableArm(state,shoulder,target,goal.upper,1/60,-1);
 assert.ok(d(shoulder,rig.wrist)>.70);assert.ok(Math.abs(d(shoulder,rig.elbow)-ARM_LENGTHS.upper)<1e-8);assert.ok(Math.abs(d(rig.elbow,rig.wrist)-ARM_LENGTHS.lower)<1e-8);
});
test('noisy elbow observations opposite one another cannot flip the elbow each frame',()=>{
 const s=createStableArm(),shoulder=v(-.2,-.3,.1),target=v(-.2,-.3,-.35);
 let previous=solveStableArm(s,shoulder,target,v(-1,0,-.1),1/60,-1).elbow;
 for(let i=0;i<90;i++){
  const rig=solveStableArm(s,shoulder,target,v(i%2===0?1:-1,0,-.1),1/60,-1);
  assert.ok(d(rig.elbow,previous)<.06);previous=rig.elbow;
 }
});
test('arm stays finite and fixed-length when wrist is collision-clamped or beyond reach',()=>{
 const s=createStableArm(),shoulder=v(.2,-.3,.1);
 for(const wrist of [v(.2,-.3,.1),v(1.6,.9,-1.4),v(-.3,-.1,-.25)]){
  const rig=solveStableArm(s,shoulder,wrist,v(0,-1,0),1/60,1);
  assert.ok(Math.abs(d(shoulder,rig.elbow)-ARM_LENGTHS.upper)<1e-8);
  assert.ok(Math.abs(d(rig.elbow,rig.wrist)-ARM_LENGTHS.lower)<1e-8);
 }
});
test('hand/pose fallback transition is continuous, but real movement follows quickly',()=>{
 const s=createStableArm(),shoulder=v(-.2,-.3,.1);
 let prior=smoothArmWrist(s,shoulder,v(-.3,-.5,-.4),1/60);
 const goal=v(.15,.09,-.36);
 let now=smoothArmWrist(s,shoulder,goal,1/60);
 assert.ok(d(now,prior)<.13);
 for(let i=0;i<14;i++)now=smoothArmWrist(s,shoulder,goal,1/60);
 assert.ok(d(now,goal)<.05);
});
test('straightness near noisy projection threshold varies smoothly',()=>{
 const src=[v(0,0,0),v(.08,0,-.3),v(.15,0,-.6)],im=[v(0,0,0),v(.035,0,0),v(.075,.008,0)];
 const a=continuousDirections(src,im),b=continuousDirections(src,[im[0],im[1],v(.075,.009,0)]);
 assert.ok(d(a.upper,b.upper)<.035&&d(a.lower,b.lower)<.035);
});
