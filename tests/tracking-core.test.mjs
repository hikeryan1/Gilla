import test from 'node:test';
import assert from 'node:assert/strict';
import {assignHands,adaptivePoint,stableGrip,faceSignal,headRate,strokeSpeed} from '../tracking-core.js';
const hand=(x,y=.5)=>Array.from({length:21},(_,i)=>({x:x+i*.001,y:y+i*.002,z:0}));
const previous=[null,null];
test('one hand needs neither face nor shoulders',()=>{
 const left=hand(.76),right=hand(.24);
 assert.equal(assignHands([left],[{label:'Right',score:.98}],previous,100)[0],left);
 assert.equal(assignHands([right],[{label:'Left',score:.98}],previous,100)[1],right);
 assert.deepEqual(assignHands([],[],previous,100),[null,null]);
});
test('hand assignment is independent of detection order and short label flicker',()=>{
 const left=hand(.72),right=hand(.25),old=[{point:left[0],time:100},{point:right[0],time:100}];
 const newLeft=hand(.70),newRight=hand(.26);
 assert.deepEqual(assignHands([newRight,newLeft],[{label:'Left',score:.99},{label:'Right',score:.99}],old,150),[newLeft,newRight]);
 assert.deepEqual(assignHands([newRight,newLeft],[{label:'Right',score:.99},{label:'Left',score:.99}],old,150),[newLeft,newRight]);
});
test('very small tracking noise is suppressed and purposeful motion converges',()=>{
 const origin={x:0,y:0,z:-1.12};
 assert.deepEqual(adaptivePoint(origin,{...origin,x:.005},.033),origin);
 let point=origin;
 for(let n=0;n<30;n++)point=adaptivePoint(point,{x:1,y:.2,z:-1.7},.033);
 assert.ok(point.x>.95&&point.z< -1.65);
});
test('grip changes require sustained detections',()=>{
 const state={candidate:false,value:false,since:0,samples:0};
 assert.equal(stableGrip(state,true,100),false);
 assert.equal(stableGrip(state,false,120),false);
 assert.equal(stableGrip(state,true,140),false);
 assert.equal(stableGrip(state,true,185),true);
 assert.equal(stableGrip(state,false,210),true);
 assert.equal(stableGrip(state,false,250),false);
});
test('head neutral is stable, either turn direction produces steering, missing face is neutral',()=>{
 const f=[{x:.4,y:.4},{x:.6,y:.4},{x:.5,y:.52}];
 const base=faceSignal(f);
 assert.deepEqual(headRate(base,base),{yaw:0,pitch:0});
 const a=faceSignal([f[0],f[1],{x:.55,y:.52}]);
 const b=faceSignal([f[0],f[1],{x:.45,y:.52}]);
 assert.ok(headRate(a,base).yaw>0);assert.ok(headRate(b,base).yaw<0);
 assert.deepEqual(headRate(null,base),{yaw:0,pitch:0});
});
test('stroke speed is frame-rate independent and does not move on return or no motion',()=>{
 const a={x:0,y:0,z:-1.5};
 const slow=strokeSpeed(a,{...a,z:-1.4},.1),fast=strokeSpeed(a,{...a,z:-1.45},.05);
 assert.ok(Math.abs(slow-fast)<1e-8&&slow>0);
 assert.equal(strokeSpeed(a,{...a,z:-1.6},.1),0);
 assert.equal(strokeSpeed(a,a,.1),0);
 assert.equal(strokeSpeed(a,{...a,y:-.16},.1)>0,true);
});
