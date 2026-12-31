import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDeviceLook,deviceAngles,deviceLookActive,enableDeviceLook,updateDeviceLook,consumeDeviceLook,recenterDeviceLook,invalidateDeviceLook} from '../device-look-core.js';
const rad=Math.PI/180;
function close(a,b,eps=.006){assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);}
function sim(){
 const s=createDeviceLook(),v={yaw:.3,pitch:-.2};let now=100;
 const sample=(a,b=90,g=0,screen=0)=>{now+=20;return updateDeviceLook(s,{alpha:a,beta:b,gamma:g},now,screen,v);};
 const frames=(count=90)=>{for(let i=0;i<count;i++){const d=consumeDeviceLook(s,.016,v);v.yaw+=d.yaw;v.pitch+=d.pitch;now+=16;}};
 enableDeviceLook(s,true,v);
 return {s,v,sample,frames};
}
test('upright portrait sensor maps rotation and tilt to camera yaw and pitch',()=>{
 close(deviceAngles({alpha:0,beta:90,gamma:0}).yaw,0);
 close(deviceAngles({alpha:40,beta:90,gamma:0}).yaw,40*rad);
 close(deviceAngles({alpha:0,beta:120,gamma:0}).pitch,30*rad);
 close(deviceAngles({alpha:0,beta:60,gamma:0}).pitch,-30*rad);
});
test('upright landscape orientation tracks rotation with calibration for either grip',()=>{
 for(const gamma of [-90,90]){
  const {s,v,sample,frames}=sim();
  sample(30,0,gamma,90);frames();close(v.yaw,.3);
  sample(80,0,gamma,90);frames();close(v.yaw,.3+50*rad);
  assert.equal(deviceLookActive(s),true);
 }
});
test('first sensor sample never jumps, one degree physical turn gives one degree view turn',()=>{
 const {v,sample,frames}=sim();sample(90);frames();close(v.yaw,.3);close(v.pitch,-.2);
 sample(130,110);frames();close(v.yaw,.3+40*rad);close(v.pitch,-.2+20*rad);
});
test('compass wrap crosses north smoothly and full turns are accumulated',()=>{
 const {v,sample,frames}=sim();sample(350);sample(359);sample(0);sample(10);frames();
 close(v.yaw,.3+20*rad);
 for(let i=1;i<=36;i++)sample((10+10*i)%360);
 frames();close(v.yaw,.3+380*rad);
});
test('sensor remains active with no repeated stationary events and never keeps spinning',()=>{
 const {s,v,sample,frames}=sim();sample(0);sample(25);frames();
 const yaw=v.yaw;frames(500);close(v.yaw,yaw,.00001);assert.ok(deviceLookActive(s));
});
test('screen orientation changes rebase without spinning the game',()=>{
 const {v,sample,frames}=sim();sample(0);sample(25);frames();
 const yaw=v.yaw,pitch=v.pitch;
 sample(170,0,90,90);frames();close(v.yaw,yaw);close(v.pitch,pitch);
 sample(185,0,90,90);frames();close(v.yaw,yaw+15*rad);
});
test('near vertical device pitch holds yaw and reacquires without flipping',()=>{
 const {v,sample,frames}=sim();sample(0);sample(10);frames();const yaw=v.yaw;
 sample(180,0,0);frames();close(v.yaw,yaw);
 sample(180,90,0);frames();close(v.yaw,yaw);sample(190,90,0);frames();close(v.yaw,yaw+10*rad);
});
test('recenter and reset preserve the selected heading and clear old targets',()=>{
 const {s,v,sample,frames}=sim();sample(0);sample(35);frames(2);
 recenterDeviceLook(s,v);const yaw=v.yaw;frames();close(v.yaw,yaw);
 sample(45);frames();close(v.yaw,yaw+10*rad);
 v.yaw=0;v.pitch=-.2;recenterDeviceLook(s,v);frames();close(v.yaw,0);
});
test('background reanchor consumes next sensor position without jumping',()=>{
 const {s,v,sample,frames}=sim();sample(0);sample(25);frames();const yaw=v.yaw;
 invalidateDeviceLook(s,v);sample(160,90);frames();close(v.yaw,yaw);
 sample(180);frames();close(v.yaw,yaw+20*rad);
});
test('invalid readings never take control; disabling restores fallback',()=>{
 const {s,v,sample}=sim();
 assert.equal(sample(null),false);assert.equal(deviceLookActive(s),false);
 assert.equal(sample(0),true);assert.equal(deviceLookActive(s),true);
 enableDeviceLook(s,false,v);assert.equal(sample(20),false);
 assert.deepEqual(consumeDeviceLook(s,.016,v),{active:false,yaw:0,pitch:0});
});
test('single discontinuous compass rebasing sample is ignored',()=>{
 const {v,sample,frames}=sim();sample(0);sample(180);frames();close(v.yaw,.3);
 sample(190);frames();close(v.yaw,.3+10*rad);
});

test('level calibration preserves yaw but allows subsequent pitch changes',()=>{
 const s=createDeviceLook(),v={yaw:0,pitch:0};enableDeviceLook(s,true,v,true);
 updateDeviceLook(s,{alpha:20,beta:64,gamma:0},100,0,v);
 updateDeviceLook(s,{alpha:55,beta:112,gamma:0},200,0,v);
 for(let i=0;i<80;i++){const d=consumeDeviceLook(s,.016,v);v.yaw+=d.yaw;v.pitch+=d.pitch;}
 close(v.pitch,48*rad);close(v.yaw,35*rad);
});

test('level calibration lets a player look down to the floor and recover the horizon',()=>{
 const s=createDeviceLook(),v={yaw:.4,pitch:0};enableDeviceLook(s,true,v,true);let at=0;
 const sample=(alpha,beta)=>updateDeviceLook(s,{alpha,beta,gamma:0},at+=100,0,v);
 const settle=()=>{for(let i=0;i<80;i++){const d=consumeDeviceLook(s,.016,v);v.yaw+=d.yaw;v.pitch+=d.pitch;}};
 sample(30,115);settle();close(v.pitch,0);sample(30,35);settle();close(v.pitch,-80*rad);close(v.yaw,.4);
 sample(30,115);settle();close(v.pitch,0);close(v.yaw,.4);
});
