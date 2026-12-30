import test from 'node:test';
import assert from 'node:assert/strict';
import {lowerBodyPose} from '../avatar-body-core.js';
const v=(x,y,z)=>({x,y,z});
test('resting avatar shoes stay on the floor in both upright and crouched posture',()=>{
 for(const eye of [1.65,1.2,.95]){
 const p=lowerBodyPose(null,eye,(1.65-eye)/.73);
 for(const i of [27,28])assert.ok(p[i].y+eye>=.074&&p[i].y+eye<.13);
 }
});
test('visible knee lift is followed without ankle observations',()=>{
 const points=[];points[23]=v(-.15,-.85,.1);points[24]=v(.15,-.85,.1);points[25]=v(-.15,-1.08,-.31);points[26]=v(.15,-1.25,.1);
 const p=lowerBodyPose(points);assert.ok(p[25].y>p[26].y);assert.ok(p[25].z<p[26].z);
 for(const i of [27,28])assert.ok(Number.isFinite(p[i].y));
});
test('untracked walking creates alternating estimated feet but no idle stepping',()=>{
 const walk=lowerBodyPose(null,1.65,0,Math.PI/2,true),rest=lowerBodyPose(null,1.65,0,Math.PI/2,false);
 assert.ok(walk[27].y>walk[28].y);assert.equal(rest[27].y,rest[28].y);
});
