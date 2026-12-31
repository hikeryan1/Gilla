import test from 'node:test';
import assert from 'node:assert/strict';
import {shoulderButtons,readyWrist} from '../joy-button-push-core.js';
import {roomStep,createRoomState,ROOM,handWorld} from '../joy-room-core.js';
import {SPAWN,relayEnvironment} from '../relay-core.js';
const available={left:true,right:true};
function run({mode='buttons',env=null}={}){
 const state=createRoomState();if(env)Object.assign(state.pos,SPAWN);
 let at=0,zl=false,zr=false,l=false,r=false,enabled=true,connected=true;
 function step(count=1){
  let result;
  for(let i=0;i<count;i++){
   at+=16;const trigger={left:zl,right:zr,available:connected?available:{}},shoulders={left:l,right:r,available:connected?available:{}};
   result=roomStep(state,{at,dt:.016,trigger,buttonControl:{mode,trigger,shoulders,enabled},cameraOn:false,environment:env,sensitivity:1.65});
  }return result;
 }
 function set(next){({zl=zl,zr=zr,l=l,r=r,enabled=enabled,connected=connected}=next);return step();}
 step();
 return {state,step,set};
}
test('combined Joy-Con shoulder buttons are recognized and unknown raw layouts are not guessed',()=>{
 const buttons=Array.from({length:17},(_,i)=>({pressed:i===4,value:i===5?1:0}));
 const pair={id:'Joy-Con (L/R) Extended Gamepad',buttons};
 assert.deepEqual(shoulderButtons([pair]),{left:true,right:true,available});
 assert.deepEqual(shoulderButtons([{id:'Joy-Con (R) Gamepad',mapping:'',buttons}]),{left:false,right:false,available:{left:false,right:false}});
});
test('either Z trigger prepares both arms and never moves the player by itself',()=>{
 for(const side of ['zl','zr']){
  const m=run();m.set({[side]:true});m.step(18);
  assert.equal(m.state.hopCount,0);assert.equal(m.state.travel,0);
  for(const k of ['left','right']){
   const a=m.state.buttonPush.poses[k];assert.ok(a.weight>.99);assert.deepEqual(a.target,readyWrist(k));
  }
 }
});
test('L alone without Z preparation does not push',()=>{const m=run();m.set({l:true});m.step(45);assert.equal(m.state.hopCount,0);assert.equal(m.state.travel,0);});
test('preparation followed by L touches the virtual floor before travelling, with recovery',()=>{
 const m=run();m.set({zl:true});m.step(10);m.set({l:true});
 assert.equal(m.state.buttonPush.phase,'down');assert.equal(m.state.travel,0);
 m.step(3);assert.equal(m.state.travel,0);assert.ok(m.state.buttonPush.poses.left.target.y<1);
 m.step(4);assert.equal(m.state.hopCount,1);assert.ok(m.state.travel>0);
 assert.ok(m.state.anchors.left);assert.equal(m.state.anchors.left.point.y,.058);assert.equal(m.state.anchors.right,null);
 const fixed={...m.state.anchors.left.point};m.step(1);assert.deepEqual(m.state.anchors.left?.point,fixed);
 m.step(45);assert.equal(m.state.hopCount,1);assert.equal(m.state.pos.y,0);assert.ok(m.state.travel>.3);
 assert.equal(m.state.buttonPush.phase,'idle');
});
test('R can push after a short tap on either prepare trigger, without camera',()=>{
 const m=run();m.set({zr:true});m.step(6);m.set({zr:false});m.step(5);m.set({r:true});m.step(10);
 assert.equal(m.state.hopCount,1);assert.ok(m.state.anchors.right||m.state.buttonPush.active?.sides.includes('right'));
});
test('both shoulder buttons launch a single stronger push with two floor contacts',()=>{
 const m=run(),n=run();
 for(const a of [m,n]){a.set({zr:true});a.step(10);}
 m.set({l:true,r:true});n.set({l:true});m.step(6);n.step(6);
 assert.equal(m.state.hopCount,1);assert.ok(m.state.anchors.left&&m.state.anchors.right);assert.ok(m.state.velocity.z<n.state.velocity.z);
});
test('opposite-trigger mode works with the mapped ZL/ZR inputs',()=>{
 const m=run({mode:'opposite'});m.set({zl:true});m.step(10);m.set({zr:true});m.step(10);
 assert.equal(m.state.hopCount,1);assert.ok(m.state.buttonPush.active?.sides.includes('right')||m.state.pos.z<3.5);
});
test('release and press another shoulder during recovery queues at most one further stroke',()=>{
 const m=run();m.set({zl:true});m.step(10);m.set({l:true});m.step(7);m.set({l:false,r:true});m.step(50);
 assert.equal(m.state.hopCount,2);assert.ok(m.state.travel>.7);
});
test('disconnect and pause cancel an unfinished stroke or existing horizontal velocity',()=>{
 for(const state of [{enabled:false},{connected:false}]){
  const m=run();m.set({zl:true});m.step(8);m.set({l:true});m.step(2);m.set(state);m.step(40);
  assert.equal(m.state.hopCount,0);assert.equal(m.state.travel,0);
  const n=run();n.set({zl:true});n.step(8);n.set({r:true});n.step(7);const z=n.state.pos.z;n.set(state);n.step(10);
  assert.equal(n.state.pos.z,z);
 }
});
test('button mode moves the actual expedition player with camera off',()=>{
 const m=run({env:relayEnvironment});m.set({zr:true});m.step(12);m.set({r:true});m.step(40);
 assert.equal(m.state.hopCount,1);assert.ok(m.state.pos.z<SPAWN.z-.3);
});

test('camera alternative allows either hand to push while only one preparation trigger is held',()=>{
 const s=createRoomState(),trigger={left:true,right:false,available};
 for(const [t,y] of [[10,.35],[43,.40]]){
  const right={visible:true,tagId:1,x:.6,y,area:.01,t,motionX:.6,motionY:y,captureHeld:false,captureAnyHeld:true};
  roomStep(s,{at:t,dt:.033,tracks:{right},neutral:{right:.01},trigger,dualReady:true,facing:'environment'});
 }
 assert.equal(s.hopCount,1);assert.ok(s.pos.z<3.5);
});

test('v20: ZL alone never prepares or moves either arm; L and R do nothing',()=>{
 const m=run({mode:'dual'});m.set({zl:true,l:true,r:true});m.step(45);
 assert.equal(m.state.hopCount,0);assert.equal(m.state.travel,0);
 assert.equal(m.state.buttonPush.poses.left,null);assert.equal(m.state.buttonPush.poses.right,null);assert.equal(m.state.extension.left,0);assert.equal(m.state.extension.right,0);
});
test('v20: only ZR prepares both hands, then ZL plants and pushes both simultaneously',()=>{
 const m=run({mode:'dual'});m.set({zr:true});m.step(12);
 assert.ok(m.state.buttonPush.poses.left.weight>.95&&m.state.buttonPush.poses.right.weight>.95);assert.equal(m.state.travel,0);
 m.set({zl:true});m.step(3);assert.equal(m.state.travel,0);
 m.step(4);assert.equal(m.state.hopCount,1);assert.ok(m.state.anchors.left&&m.state.anchors.right);
 assert.equal(m.state.anchors.left.point.y,.058);assert.equal(m.state.anchors.right.point.y,.058);
 m.step(35);assert.equal(m.state.hopCount,1);assert.ok(m.state.travel>.3);
});
test('v20: a tapped ZR remains prepared until ZL is pressed, and one tap only moves once',()=>{
 const m=run({mode:'dual'});m.set({zr:true});m.step(8);m.set({zr:false});m.step(260);
 assert.ok(m.state.buttonPush.poses.left.weight>.99);assert.equal(m.state.hopCount,0);
 m.set({zl:true});m.step(30);assert.equal(m.state.hopCount,1);
 m.set({zl:false});m.step(20);m.set({zl:true});m.step(35);assert.equal(m.state.hopCount,1);
});
test('v20: holding ZR and tapping ZL repeatedly launches two-palm pushes without camera',()=>{
 const m=run({mode:'dual',env:relayEnvironment});m.set({zr:true});m.step(10);
 m.set({zl:true});m.step(8);m.set({zl:false});m.step(10);m.set({zl:true});m.step(45);
 assert.equal(m.state.hopCount,2);assert.ok(m.state.pos.z<SPAWN.z-.7);
});

test('v21: rapid ZL presses increase bounded propulsion compared with spaced presses',()=>{
 const fast=run({mode:'dual'}),slow=run({mode:'dual'});
 for(const m of [fast,slow]){m.set({zr:true});m.step(10);m.set({zl:true});m.step(8);m.set({zl:false});}
 fast.step(8);slow.step(52);
 for(const m of [fast,slow]){m.set({zl:true});m.step(55);}
 assert.equal(fast.state.hopCount,2);assert.equal(slow.state.hopCount,2);
 assert.ok(fast.state.travel>slow.state.travel,JSON.stringify({fast:fast.state.travel,slow:slow.state.travel}));
 assert.ok(Math.hypot(fast.state.velocity.x,fast.state.velocity.z)<=13);
});
