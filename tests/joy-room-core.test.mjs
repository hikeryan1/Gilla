import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoomState,roomStep,localHand,rotateLocal,handWorld,ROOM} from '../joy-room-core.js';
const both={left:true,right:true,available:{left:true,right:true}},none={left:false,right:false,available:{left:true,right:true}},left={left:true,right:false,available:{left:true,right:true}};
const track=(t,area=.01,x=.4,y=.76)=>({visible:true,x,y,area,t});
const make=()=>{
 const s=createRoomState();
 function step(t,l=track(t),r=null,tr=left,extra={}){return roomStep(s,{tracks:{left:l,right:r},neutral:{left:.01,right:.01},trigger:tr,facing:'environment',yaw:0,at:t,dt:1/30,...extra});}
 return {s,step};
};
test('front and rear camera depth map the correct reach direction',()=>{
 const a=track(0,.02);assert.ok(localHand(a,.01,'environment').z>-.85);assert.ok(localHand(a,.01,'user').z<-.85);
 assert.ok(localHand(track(0,.01,.2),.01,'user').x>0);
 assert.equal(localHand({...a,visible:false},.01,'user'),null);
});
test('first trigger contact anchors without an unexplained movement',()=>{const {s,step}=make();const result=step(10);assert.equal(result.contacts.left,'floor');assert.equal(s.pos.z,3.5);});
test('single rear controller pushing backward moves the avatar forward',()=>{const {s,step}=make();step(10);step(43,track(43,.012));step(76,track(76,.016));assert.ok(s.pos.z<3.30);assert.equal(s.pos.y,0);});
test('front facing backward push also moves forward',()=>{const {s,step}=make();step(10,track(10),null,left,{facing:'user'});step(43,track(43,.008),null,left,{facing:'user'});step(76,track(76,.0065),null,left,{facing:'user'});assert.ok(s.pos.z<3.3);});
test('two hands can contribute together without double teleporting',()=>{const {s,step}=make();step(10,track(10),track(10,.01,.6),both);step(43,track(43,.012),track(43,.012,.6),both);assert.ok(s.pos.z<3.5&&s.pos.z>=3.2-1e-6);});
test('unpressed buttons, unmapped or disconnected devices cannot propel avatar',()=>{const {s,step}=make();for(let t=0;t<240;t+=33)step(t,track(t,.01+t*.00002),null,none);assert.equal(s.pos.z,3.5);
 step(250,track(250),null,{...left,available:{left:false,right:true}});step(283,track(283,.02),null,{...left,available:{left:false,right:true}});assert.equal(s.pos.z,3.5);
});
test('comfortable high grip can drive the virtual floor without real reaching down',()=>{const {s,step}=make();const r=step(10,track(10,.01,.4,.25));assert.equal(r.contacts.left,'floor');step(43,track(43,.014,.4,.30));assert.ok(s.pos.z<3.5);});
test('release, tracking loss, and orientation pause immediately end movement',()=>{for(const mode of ['release','loss','turn']){
 const {s,step}=make();step(10);step(43,track(43,.014));let z=s.pos.z;
 const r=mode==='release'?step(76,track(76,.018),null,none):mode==='loss'?step(76,null):step(76,track(76,.018),null,left,{allow:false});assert.equal(s.pos.z,z);assert.equal(r.contacts.left,null);
 }});
test('reacquired hand and duplicate/stale samples cannot create large movement',()=>{const {s,step}=make();step(10);step(43,null);const z=s.pos.z;step(76,track(76,.03));assert.equal(s.pos.z,z);step(109,track(76,.03));assert.equal(s.pos.z,z);step(500,track(76,.03));assert.equal(s.pos.z,z);});
test('many still frames do not create drift',()=>{const {s,step}=make();for(let i=1;i<80;i++)step(i*33,track(i*33));assert.equal(s.pos.z,3.5);});
test('yaw rotates push direction and no joystick input is needed',()=>{const {s,step}=make();const e={yaw:Math.PI/2};step(10,track(10),null,left,e);step(43,track(43,.016),null,left,e);assert.ok(s.pos.x<0);assert.ok(Math.abs(s.pos.z-3.5)<.00001);});
test('climb requires the near wall and downward controller motion raises avatar only virtually',()=>{const {s,step}=make();s.pos.z=ROOM.minZ+.82;
 const a=step(10,track(10,.01,.5,.35));assert.equal(a.contacts.left,'wall');step(43,track(43,.01,.5,.47));assert.ok(s.pos.y>0);const height=s.pos.y;step(76,track(76,.01,.5,.5),null,none);assert.ok(s.pos.y<height);});
test('room boundaries clamp position',()=>{const {s,step}=make();s.pos.z=ROOM.minZ+.321;step(10);step(43,track(43,.018));assert.ok(s.pos.z>=ROOM.minZ+.32);});

test('downward motion works without changing depth and release resets the stroke',()=>{const {s,step}=make();step(10,track(10,.01,.4,.3));step(43,track(43,.01,.4,.39));assert.ok(s.pos.z<3.35);const z=s.pos.z;step(76,track(76,.01,.4,.3),null,none);assert.equal(s.pos.z,z);});
test('visual pose persists on loss but stale tracking never moves the player',()=>{const {s,step}=make();step(10);step(43,track(43,.014));const z=s.pos.z,pose={...s.visualHands.left};step(76,null);assert.deepEqual(s.visualHands.left,pose);assert.equal(s.pos.z,z);assert.equal(s.contacts.left,null);});
test('lower camera frame rates still accept small deliberate pushes',()=>{const {s,step}=make();step(10);step(190,track(190,.014));assert.ok(s.pos.z<3.5);});

import {visualWrist} from '../joy-room-core.js';
test('wrist targets project to the actual viewport and respond to pitch without changing shoulder origin',()=>{
 const a=localHand(track(0,.01,.75,.25),.01,'environment');
 const r=visualWrist(a,{aspect:2,pitch:0,fov:77}),n=visualWrist(a,{aspect:2,pitch:.4,fov:77});
 const tangent=Math.tan(77*Math.PI/360);
 assert.ok(Math.abs(r.x/(-r.z*tangent*2)-.5)<1e-8);
 assert.ok(Math.abs((r.y-ROOM.eye)/(-r.z*tangent)-.5)<1e-8);
 assert.ok(n.y>r.y);
});
test('one lost hand stops its motion even if the other trigger remains held',()=>{
 const {s,step}=make();step(10,track(10),track(10,.01,.6),both);
 step(43,track(43,.014),track(43,.01,.6),both);const z=s.pos.z;
 step(76,null,track(43,.01,.6),both);assert.equal(s.pos.z,z);
 step(109,track(109,.028),track(109,.01,.6),both);assert.equal(s.pos.z,z);
});
test('edge clipping does not create a false forward impulse or hand teleport on return',()=>{
 const {s,step}=make();step(10);step(43,track(43,.014));const z=s.pos.z,pose={...s.visualHands.left};
 step(76,{...track(76,.003,.98,.89),partial:true});assert.equal(s.pos.z,z);assert.deepEqual(s.visualHands.left,pose);
 step(109,track(109,.005,.93,.85));assert.equal(s.pos.z,z);
 assert.ok(Math.hypot(s.visualHands.left.x-pose.x,s.visualHands.left.y-pose.y,s.visualHands.left.z-pose.z)<.16);
});
test('a held stationary second hand does not dampen an active first hand',()=>{
 const one=make(),two=make();one.step(10);two.step(10,track(10),track(10,.01,.6),both);
 one.step(43,track(43,.013));two.step(43,track(43,.013),track(43,.01,.6),both);
 assert.equal(one.s.pos.z,two.s.pos.z);
});
