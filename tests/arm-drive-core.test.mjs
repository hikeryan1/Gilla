import test from 'node:test';
import assert from 'node:assert/strict';
import {createArmDrive,updateArmDrive,consumeArmDrive} from '../arm-drive-core.js';
const p=(x=0,y=.40,z=-1,flags={})=>({x,y,z,space:'torso',...flags});
test('small downward push produces forward displacement; upward recovery does not create reverse movement',()=>{
 const s=createArmDrive();updateArmDrive(s,[p(),null],0,0);updateArmDrive(s,[p(0,.55,-.96),null],40,40);
 assert.ok(consumeArmDrive(s,40,.04).z<0);
 updateArmDrive(s,[p(0,.40,-1),null],80,80);assert.ok(consumeArmDrive(s,80,.04).z<=0);
 assert.equal(consumeArmDrive(s,400,.04).z,0);
});
test('side pushes move opposite to the hand',()=>{
 const s=createArmDrive();updateArmDrive(s,[p(),null],0,0);updateArmDrive(s,[p(.18,.40),null],40,40);
 assert.ok(consumeArmDrive(s,40,.04).x<0);
});
test('circle, gripping, occlusion, stale or re-acquired hands cannot produce movement',()=>{
 for(const flag of [{circle:true},{held:true},{closed:true}]){
  const s=createArmDrive();updateArmDrive(s,[p(),null],0,0);updateArmDrive(s,[p(0,.60,-.7,flag),null],40,40);assert.deepEqual(consumeArmDrive(s,40,.04),{x:0,z:0});
 }
 const s=createArmDrive();updateArmDrive(s,[p(),null],0,0);updateArmDrive(s,[null,null],40,40);updateArmDrive(s,[p(0,.60,-.7),null],80,80);assert.deepEqual(consumeArmDrive(s,80,.04),{x:0,z:0});
});
test('larger push distance increases actual travel without throwing away capped budget',()=>{
 function travel(g){const s=createArmDrive();updateArmDrive(s,[p(),null],0,0);updateArmDrive(s,[p(0,.62,-.86),null],40,40);
 let sum=0;for(let t=55;t<337;t+=15){updateArmDrive(s,[p(0,.62,-.86),null],t,t);sum-=consumeArmDrive(s,t,.015,g).z;}return sum;}
 assert.ok(travel(1.7)>travel(1)*1.35);
});
test('straight open palm is distinct from a relaxed folded hand',async()=>{
 const {drivePalmOpen}=await import('../arm-drive-core.js');
 const w=Array.from({length:21},()=>({x:0,y:0,z:0}));
 for(const base of [5,9,13,17])for(let i=0;i<4;i++)w[base+i]={x:(base-9)*.002,y:.08,z:-i*.025};
 assert.equal(drivePalmOpen([],w),true);
 for(const base of [5,9,13,17])w[base+3]={...w[base],z:-.007};
 assert.equal(drivePalmOpen([],w),false);
});
