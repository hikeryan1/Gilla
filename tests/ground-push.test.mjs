import test from 'node:test';
import assert from 'node:assert/strict';
import {floorWristTarget,updateFloorAnchor,floorStanceWeight} from '../ground-push-core.js';
import {lowerBodyPose,upperBodyPose} from '../avatar-body-core.js';
const v=(x,y,z)=>({x,y,z}),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
test('virtual stance makes the floor reachable without stretching an arm or putting ankle beneath floor',()=>{
 const upright=lowerBodyPose(null,1.65,0),low=lowerBodyPose(null,.84,0,0,false,1);
 const a=upperBodyPose(upright[23]).shoulders[0],b=upperBodyPose(low[23]).shoulders[0];
 assert.equal(floorWristTarget(v(a.x,a.y+1.65,a.z),v(-.3,0,-.3),0),null);
 const shoulder=v(b.x,b.y+.84,b.z),wrist=floorWristTarget(shoulder,v(b.x-.05,0,b.z-.32),0);
 assert.ok(wrist&&Math.abs(wrist.y-.035)<1e-8&&dist(shoulder,wrist)<.723);
 for(const i of [0,1]){
  assert.ok(low[27+i].y+.84>=.0749);
  assert.ok(Math.abs(dist(low[23+i],low[25+i])-.41)<1e-8);
  assert.ok(Math.abs(dist(low[25+i],low[27+i])-.40)<1e-8);
 }
});
test('virtual palm stays planted as the body moves within reach; it releases when recovery starts',()=>{
 const shoulder=v(-.2,.65,.1),desired=v(-.24,0,-.22);
 const first=updateFloorAnchor(null,shoulder,desired,0,true);
 assert.ok(first.anchor);
 const moved=updateFloorAnchor(first.anchor,v(-.2,.65,.02),v(-.24,0,-.30),0,true);
 assert.deepEqual(moved.anchor,first.anchor);
 const released=updateFloorAnchor(moved.anchor,shoulder,desired,0,false);assert.equal(released.anchor,null);
});
test('an unreachable ground or platform surface does not stretch the arm',()=>{
 assert.equal(floorWristTarget(v(0,1.3,0),v(0,0,-.3),0),null);
 const elevated=floorWristTarget(v(0,1.3,0),v(0,.7,-.5),.7);
 assert.ok(elevated&&dist(elevated,v(0,1.3,0))<=.722001);
});
test('virtual ground stance transitions smoothly in both directions',()=>{
 let weight=0;for(let i=0;i<12;i++){const next=floorStanceWeight(weight,true,1/60);assert.ok(next>weight&&next-weight<.31);weight=next;}
 assert.ok(weight>.95);let prev=weight;for(let i=0;i<24;i++){weight=floorStanceWeight(weight,false,1/60);assert.ok(weight<prev);prev=weight;}
 assert.ok(weight<.04);
});
