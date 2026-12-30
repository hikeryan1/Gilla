import test from 'node:test';
import assert from 'node:assert/strict';
import {createPalmJump,updatePalmJump,consumePalmJump} from '../palm-jump-core.js';
const pair=(l,r,extra={})=>[{x:-.4,height:l,space:'body',open:true,...extra},{x:.4,height:r,space:'body',open:true,...extra}];
const step=(s,l,r,t,extra)=>updatePalmJump(s,pair(l,r,extra),t,t);
test('two raised palms followed by a short controlled lowering gives exactly one virtual jump',()=>{
 const s=createPalmJump();step(s,.12,.1,100);assert.equal(consumePalmJump(s,100),0);
 assert.equal(step(s,.06,.05,140),true);assert.equal(consumePalmJump(s,140),0);
 assert.equal(step(s,-.025,-.03,180),true);assert.ok(consumePalmJump(s,182)>4);assert.equal(consumePalmJump(s,183),0);
 step(s,-.25,-.25,220);step(s,-.4,-.4,650);assert.equal(consumePalmJump(s,650),0);
});
test('a stationary high pose, hand raising and a one-hand movement never jump',()=>{
 const s=createPalmJump();step(s,-.2,-.3,100);step(s,.1,.1,140);step(s,.12,.12,180);
 step(s,.13,.13,220);step(s,-.15,.13,260);assert.equal(consumePalmJump(s,260),0);
});
test('both hands can descend a fraction of a second apart',()=>{
 const s=createPalmJump();step(s,.12,.1,100);step(s,.02,.07,140);step(s,-.03,-.025,180);assert.ok(consumePalmJump(s,185)>4);
});
test('blocked hands, lost landmarks and stale samples disarm jumping',()=>{
 for(const bad of [[null,null],pair(.06,.06,{blocked:true}),pair(.04,.04,{open:false})]){
  const s=createPalmJump();step(s,.12,.1,100);updatePalmJump(s,bad,140,140);step(s,-.1,-.1,180);assert.equal(consumePalmJump(s,185),0);
 }
 const s=createPalmJump();step(s,.12,.1,100);updatePalmJump(s,pair(-.1,-.1),140,500);assert.equal(consumePalmJump(s,500),0);
});
test('the same gesture cannot repeat until both hands are raised again',()=>{
 const s=createPalmJump();step(s,.15,.15,100);step(s,-.02,-.02,140);assert.ok(consumePalmJump(s,145)>4);
 step(s,-.24,-.24,700);step(s,-.36,-.36,740);assert.equal(consumePalmJump(s,740),0);
 step(s,.15,.15,800);step(s,-.02,-.02,840);assert.ok(consumePalmJump(s,845)>4);
});
