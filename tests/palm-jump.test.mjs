import test from 'node:test';
import assert from 'node:assert/strict';
import {createPalmJump,updatePalmJump,consumePalmJump,confirmPalmJump,poseJumpPair,palmJumpLabel} from '../palm-jump-core.js';
const pair=(l,r,extra={})=>[{x:-.4,height:l,space:'body',open:true,...extra},{x:.4,height:r,space:'body',open:true,...extra}];
const step=(s,l,r,t,extra)=>updatePalmJump(s,pair(l,r,extra),t,t);
test('two raised wrists followed by a short lowering gives exactly one virtual jump',()=>{
 const s=createPalmJump();step(s,.12,.1,100);assert.equal(consumePalmJump(s,100),0);
 assert.equal(step(s,.06,.05,140),true);assert.equal(consumePalmJump(s,140),0);
 assert.equal(step(s,-.025,-.03,180),true);assert.ok(consumePalmJump(s,182)>4);
 assert.equal(consumePalmJump(s,183),0);step(s,-.25,-.25,220);step(s,-.4,-.4,650);assert.equal(consumePalmJump(s,650),0);
});
test('a stationary high pose, hand raising and a one-wrist movement never jump',()=>{
 const s=createPalmJump();step(s,-.2,-.3,100);step(s,.1,.1,140);step(s,.12,.12,180);
 step(s,.13,.13,220);step(s,-.15,.13,260);assert.equal(consumePalmJump(s,260),0);
});
test('both wrists can descend a fraction of a second apart',()=>{
 const s=createPalmJump();step(s,.12,.1,100);step(s,.02,.07,140);step(s,-.03,-.025,180);assert.ok(consumePalmJump(s,185)>4);
});
test('brief dropout does not erase a raised pose but disappearance alone cannot jump',()=>{
 const s=createPalmJump();step(s,.12,.1,100);updatePalmJump(s,[null,null],140,140);assert.equal(consumePalmJump(s,140),0);
 step(s,-.03,-.03,180);assert.ok(consumePalmJump(s,185)>4);
 const t=createPalmJump();step(t,.12,.1,100);updatePalmJump(t,[null,null],400,400);step(t,-.4,-.4,450);assert.equal(consumePalmJump(t,450),0);
});
test('alternate wrist visibility still permits a jump when both actual down observations arrive',()=>{
 const s=createPalmJump();step(s,.12,.12,100);
 updatePalmJump(s,[pair(-.02,0)[0],null],145,145);assert.equal(consumePalmJump(s,145),0);
 updatePalmJump(s,[null,pair(0,-.02)[1]],190,190);assert.ok(consumePalmJump(s,190)>4);
});
test('known held item or stale samples cancel unfinished jumping',()=>{
 const s=createPalmJump();step(s,.12,.1,100);updatePalmJump(s,pair(.06,.06,{blocked:true}),140,140);step(s,-.4,-.4,180);assert.equal(consumePalmJump(s,185),0);
 const t=createPalmJump();step(t,.12,.1,100);updatePalmJump(t,pair(-.1,-.1),140,500);assert.equal(consumePalmJump(t,500),0);
});
test('a jump must rearm with a new lift rather than continuing to lower both wrists',()=>{
 const s=createPalmJump();step(s,.15,.15,100);step(s,.04,.04,140);assert.ok(consumePalmJump(s,145)>4);confirmPalmJump(s,145);
 step(s,.0,.0,700);step(s,-.14,-.14,740);assert.equal(consumePalmJump(s,740),0);
 step(s,.10,.10,800);step(s,-.06,-.06,840);assert.ok(consumePalmJump(s,845)>4);
});
test('chest-level ready gesture remains armed after a long high hold',()=>{
 const s=createPalmJump();for(let t=100;t<3100;t+=100)step(s,-.18,-.17,t);
 assert.match(palmJumpLabel(s,3000),/Ready/);
 step(s,-.29,-.29,3100);assert.ok(consumePalmJump(s,3100)>4);
});
test('jump buffer retains a confirmed gesture briefly until grounded',()=>{
 const s=createPalmJump();step(s,0,0,100);step(s,-.12,-.12,150);
 assert.equal(consumePalmJump(s,160,false),0);assert.ok(consumePalmJump(s,240,true)>4);assert.equal(consumePalmJump(s,241),0);
});
test('raw pose wrists recognize a raised hand motion without detailed finger landmarks',()=>{
 function pose(y){
  const p=Array.from({length:33},()=>null),v=(x,y)=>({x,y,visibility:.95,presence:.95});p[11]=v(.35,.40);p[12]=v(.65,.40);p[15]=v(.28,y);p[16]=v(.72,y);return p;
 }
 const s=createPalmJump();updatePalmJump(s,poseJumpPair(pose(.40),4/3),100,100);
 updatePalmJump(s,poseJumpPair(pose(.46),4/3),180,180);
 assert.ok(consumePalmJump(s,180)>4);
 const blocked=poseJumpPair(pose(.4),4/3,[true,false]);assert.equal(blocked[0].blocked,true);
 const low=pose(.4);low[15].visibility=.1;assert.equal(poseJumpPair(low,4/3)[0],null);
});
