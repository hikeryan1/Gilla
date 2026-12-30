import test from 'node:test';
import assert from 'node:assert/strict';
import {createNaturalHand,updateNaturalHand,sampleNaturalHand} from '../natural-hand-core.js';
import {createStableArm,trackedArmGoal,smoothArmWrist,solveStableArm} from '../stable-arm-core.js';
const coords=[[0,0],[-.03,-.015],[-.05,-.04],[-.06,-.07],[-.07,-.1],[-.04,-.09],[-.04,-.13],[-.04,-.17],[-.04,-.21],[0,-.10],[0,-.15],[0,-.19],[0,-.23],[.04,-.09],[.04,-.14],[.04,-.18],[.04,-.21],[.07,-.08],[.07,-.12],[.07,-.16],[.07,-.18]];
const image=(a=0,s=.4)=>coords.map(([x,y])=>({x:.5+s*(Math.cos(a)*x-Math.sin(a)*y),y:.5+s*(Math.sin(a)*x+Math.cos(a)*y),z:0}));
const world=(a=0)=>coords.map(([x,y])=>({x:.45*(Math.cos(a)*x-Math.sin(a)*y),y:.45*(Math.sin(a)*x+Math.cos(a)*y),z:0}));
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),v=(x,y,z)=>({x,y,z});
test('metric skeleton preserves all segment lengths when rotating and changing distance',()=>{
 const s=createNaturalHand();updateNaturalHand(s,image(),world(),1,100);const a=sampleNaturalHand(s,100);
 updateNaturalHand(s,image(Math.PI/2,.2),world(Math.PI/2),1,140);const b=sampleNaturalHand(s,140);
 assert.deepEqual(b[0],v(0,0,0));for(const [i,j] of [[0,5],[5,6],[6,7],[7,8],[0,9],[9,10],[10,11],[11,12]])assert.ok(Math.abs(d(a[i],a[j])-d(b[i],b[j]))<1e-8);
 assert.ok(b[12].x<-.1);
});
test('no-metric hand fallback does not grow beyond a reasonable hand size',()=>{
 const s=createNaturalHand();const im=image();im[8].z=3;updateNaturalHand(s,im,null,1,100);const p=sampleNaturalHand(s,100);assert.ok(d(p[7],p[8])<=.058001);assert.equal(sampleNaturalHand(s,900),null);
});
test('straight arms remain extended when sweeping between two directions',()=>{
 const s=createStableArm(),shoulder=v(-.2,-.3,.1),a=v(-.929,-.3,.1),b=v(-.2,.429,.1);
 smoothArmWrist(s,shoulder,a,1/60);
 for(let i=0;i<12;i++){const p=smoothArmWrist(s,shoulder,b,1/60);assert.ok(d(p,shoulder)>.725);}
});
test('arm follows side, overhead and forward positions without invented bend',()=>{
 const shoulder=v(-.2,-.3,.1),base=v(-.37,-.43,0);
 for(const [hand,dir] of [[v(-1.65,-.43,-.82),v(-1,0,0)],[v(-.37,.85,-.82),v(0,1,0)],[v(-.37,-.43,-1.8),v(0,0,-1)]]){
  const goal=trackedArmGoal(shoulder,hand,base,{upper:dir,lower:dir},1,-1);
  const rig=solveStableArm(createStableArm(),shoulder,goal.target,goal.upper,1/60,-1);
  assert.ok(d(shoulder,rig.wrist)>.72);const q=v(rig.wrist.x-shoulder.x,rig.wrist.y-shoulder.y,rig.wrist.z-shoulder.z);
  assert.ok((q.x*dir.x+q.y*dir.y+q.z*dir.z)>.70);
 }
});
