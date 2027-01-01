import test from 'node:test';
import assert from 'node:assert/strict';
import {CONTROLS,defaultBindings,readPadControls,learnBinding,stickVector} from '../joy-pad-core.js';
import {readGamepads} from '../controller-test-core.js';
import {createRoomState,roomStep} from '../joy-room-core.js';
const paired='Joy-Con (L/R) Extended Gamepad';
const pad=(id=paired,{index=0,mapping='',press=[],axes=[0,0,0,0]}={})=>readGamepads([{id,index,mapping,buttons:Array.from({length:17},(_,i)=>({pressed:press.includes(i),value:Number(press.includes(i))})),axes}]);
const control=name=>CONTROLS.find(c=>c.name===name);
test('recognized paired Joy-Cons map all twelve inputs; left pickup is UP, not down',()=>{
 const devices=pad(paired,{press:[6,7,12,2,4,5,14,3],axes:[.8,-.9,-.4,.2]});
 const p=readPadControls(devices);assert.equal(Object.keys(p.bindings).length,12);
 assert.equal(p.trigger.left,true);assert.equal(p.trigger.right,true);assert.equal(p.grabButtons.left,true);assert.equal(p.grabButtons.right,true);
 assert.equal(p.shoulders.left,true);assert.equal(p.shoulders.right,true);
 assert.deepEqual(p.sticks.left,{x:.8,y:.9,available:true});assert.deepEqual(p.sticks.right,{x:-.4,y:-.2,available:true});
 assert.equal(readPadControls(pad(paired,{press:[13]})).grabButtons.left,false);
 assert.equal(p.selectButtons.left,true);assert.equal(p.selectButtons.right,true);
 const onlyY=readPadControls(pad(paired,{press:[3]}));assert.equal(onlyY.grabButtons.right,false);assert.equal(onlyY.selectButtons.right,true);
});
test('raw unknown layouts do not silently assume standard axes or buttons',()=>{
 const p=readPadControls(pad('Joy-Con (R) Gamepad',{press:[3]}));
 assert.equal(Object.keys(p.bindings).length,0);assert.equal(p.grabButtons.right,false);assert.equal(p.sticks.right.available,false);
});
test('raw controller mappings learn distinct input edges and keep working after index changes',()=>{
 const id='Joy-Con (R) Gamepad',start=pad(id),press=pad(id,{press:[9]});
 const b=learnBinding(control('grabRight'),start,start,press);
 assert.equal(b.index,9);assert.equal(learnBinding(control('prepare'),start,start,press,{grabRight:b}),null);
 assert.equal(readPadControls(pad(id,{index:3,press:[9]}),{grabRight:b}).grabButtons.right,true);
 assert.equal(readPadControls([],{grabRight:b}).grabButtons.right,false);
});
test('learned stick direction and small neutral bias normalize consistently',()=>{
 const id='Joy-Con (L) Gamepad',start=pad(id,{axes:[.05,.06,0,0]}),up=pad(id,{axes:[.05,.90,0,0]});
 const b=learnBinding(control('leftY'),start,start,up);assert.equal(b.index,1);assert.equal(b.sign,1);assert.ok(Math.abs(b.center-.06)<.001);
 assert.equal(readPadControls(start,{leftY:b}).values.leftY,0);
 assert.equal(readPadControls(pad(id,{axes:[.05,1,0,0]}),{leftY:b}).values.leftY,1);
});
test('independent stick deadzones prevent drift and normalize diagonal motion',()=>{
 assert.deepEqual(stickVector({x:.06,y:.08,available:true}),{x:0,y:0,magnitude:0});
 const p=stickVector({x:1,y:1,available:true});assert.ok(Math.abs(Math.hypot(p.x,p.y)-1)<1e-9);
 assert.deepEqual(stickVector({x:1,y:1,available:false}),{x:0,y:0,magnitude:0});
});
test('camera-free ZR preparation and ZL push move through virtual floor contact',()=>{
 const state=createRoomState();let t=0;
 for(let i=0;i<120;i++){
  t+=16.667;
  const p=readPadControls(pad(paired,{press:i===12?[7,6]:i<40?[7]:[]}));
  roomStep(state,{at:t,dt:1/60,allow:false,cameraOn:false,tracks:{},trigger:p.trigger,buttonControl:{mode:'dual',trigger:p.trigger,shoulders:p.shoulders,enabled:true},sensitivity:1.65});
 }
 assert.ok(state.hopCount>=1);assert.ok(state.travel>.3);
});

test('explicit right X mapping switches the paired Y default to the other face slot',()=>{
 const d=pad(paired,{press:[3]});
 const saved={grabRight:{kind:'button',index:3,id:paired,key:d[0].key}};
 const p=readPadControls(d,saved);assert.equal(p.grabButtons.right,true);assert.equal(p.selectButtons.right,false);assert.equal(p.bindings.selectRight.index,2);
});
