import test from 'node:test';
import assert from 'node:assert/strict';
import {createBodyMotion,updateBodyMotion,crouchAmount,consumeBodyJump,consumeHeadLook} from '../body-motion-core.js';
const p=(x,y,z=0)=>({x,y,z,visibility:1,presence:1});
function pose(d=0,feet=0,head=0){
 const a=Array(33).fill(null);
 [[11,.39,.30+d],[12,.61,.30+d],[23,.43,.54+d],[24,.57,.54+d],[25,.43,.72],[26,.57,.72],[27,.43,.89+feet],[28,.57,.89+feet],[0,.5+head,.16+d],[2,.475,.145+d],[5,.525,.145+d],[9,.48,.19+d],[10,.52,.19+d]].forEach(([i,x,y])=>a[i]=p(x,y));
 return a;
}
test('crouch follows both hips and shoulders and releases on standing',()=>{
 const s=createBodyMotion();updateBodyMotion(s,pose(),0,0);updateBodyMotion(s,pose(.12),80,80);
 assert.ok(crouchAmount(s,80)>.4);assert.equal(consumeBodyJump(s,80),false);
 updateBodyMotion(s,pose(),160,160);assert.equal(crouchAmount(s,160),0);
});
test('airborne signal requires both feet, upward torso and fresh observation',()=>{
 const s=createBodyMotion();updateBodyMotion(s,pose(),0,0);updateBodyMotion(s,pose(-.09,-.10),100,100);
 assert.equal(consumeBodyJump(s,110),true);assert.equal(consumeBodyJump(s,115),false);
 const t=createBodyMotion();updateBodyMotion(t,pose(),0,0);
 const a=pose(-.09,-.10);a[28]=null;updateBodyMotion(t,a,100,100);
 assert.equal(consumeBodyJump(t,110),false);
});
test('head turn changes view without continuous spin or stale movement',()=>{
 const s=createBodyMotion();updateBodyMotion(s,pose(),0,0);updateBodyMotion(s,pose(0,0,.022),40,40);
 assert.ok(consumeHeadLook(s,40,.04).yaw>0);
 for(let i=0;i<70;i++)consumeHeadLook(s,50,.05);
 assert.ok(Math.abs(consumeHeadLook(s,60,.05).yaw)<.0001);
 assert.equal(consumeHeadLook(s,500,.05).yaw,0);
 updateBodyMotion(s,pose(0,0,-.02),520,520);
 assert.equal(consumeHeadLook(s,520,.05).yaw,0);
});
