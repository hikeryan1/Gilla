import test from 'node:test';
import assert from 'node:assert/strict';
import {handsOverlap,recordMotion,throwVelocity} from '../interaction-core.js';
const hand=(x,y)=>Array.from({length:21},(_,i)=>({x:x+(i%4)*.01,y:y+Math.floor(i/4)*.02}));
test('merged and occluded hands are uncertain; distant hands stay independent',()=>{
 assert.equal(handsOverlap([hand(.4,.4),hand(.405,.405)]),true);
 assert.equal(handsOverlap([hand(.2,.4),hand(.7,.4)]),false);
 assert.equal(handsOverlap([hand(.4,.4)],1,[{x:.4,y:.4},{x:.41,y:.4}]),true);
});
test('throw uses fresh local displacement, never repeats old momentum',()=>{
 const s=[];recordMotion(s,{x:0,y:0,z:0},100);recordMotion(s,{x:0,y:0,z:-.2},200);
 assert.ok(throwVelocity(s,210).z<-3);
 assert.equal(throwVelocity(s,500).z,0);
 recordMotion(s,{x:10,y:10,z:10},200);assert.equal(s.length,2);
});
test('metric fingers extended toward camera are not a fist',async()=>{
 const {metricGrip}=await import('../interaction-core.js');
 const w=Array.from({length:21},()=>({x:0,y:0,z:0}));
 for(const base of [5,9,13,17])for(let i=0;i<4;i++)w[base+i]={x:(base-9)*.002,y:.08,z:-i*.025};
 assert.equal(metricGrip(w),false);
 for(const base of [5,9,13,17])w[base+3]={...w[base],z:-.007};
 assert.equal(metricGrip(w),true);
});
