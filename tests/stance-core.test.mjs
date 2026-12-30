import test from 'node:test';
import assert from 'node:assert/strict';
import {createStanceGuard,updateStanceGuard,stanceBlocked} from '../stance-core.js';
const p=(x,y)=>({x,y,z:0,visibility:1,presence:1});
function pose(x=0){const a=Array(33).fill(null);for(const [i,v,y] of [[11,.4,.3],[12,.6,.3],[23,.43,.53],[24,.57,.53],[25,.43,.72],[26,.57,.72],[27,.43,.9],[28,.57,.9]])a[i]=p(v+x,y);return a;}
test('one leg rising pauses arm movement without creating any travel',()=>{
 const s=createStanceGuard();updateStanceGuard(s,pose(),0,0);
 const a=pose();a[25].y-=.055;a[27].y-=.08;updateStanceGuard(s,a,40,40);
 assert.equal(stanceBlocked(s,40),true);
 updateStanceGuard(s,pose(),500,500);updateStanceGuard(s,pose(),960,960);
 assert.equal(stanceBlocked(s,960),false);
});
test('shifting the whole torso pauses arm movement even when feet are cropped',()=>{
 const s=createStanceGuard();const a=pose();a[27]=a[28]=null;updateStanceGuard(s,a,0,0);
 const b=pose(.055);b[27]=b[28]=null;updateStanceGuard(s,b,50,50);
 assert.equal(stanceBlocked(s,50),true);
});
test('still stance and symmetric lowering do not block',()=>{
 const s=createStanceGuard();updateStanceGuard(s,pose(),0,0);
 const b=pose();for(const i of [11,12,23,24])b[i].y+=.035;
 updateStanceGuard(s,b,60,60);assert.equal(stanceBlocked(s,60),false);
});
test('fore-aft leg movement is also a walking signal',()=>{
 const s=createStanceGuard();updateStanceGuard(s,pose(),0,0);const a=pose();a[27].z=-.08;a[28].z=.08;updateStanceGuard(s,a,40,40);assert.equal(stanceBlocked(s,40),true);
});
