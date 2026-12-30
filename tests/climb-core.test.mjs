import test from 'node:test';
import assert from 'node:assert/strict';
import {createClimb,resetClimb,updateClimb,consumeClimb,climbAnchor,climbing,releaseClimb} from '../climb-core.js';
const hold={id:1,x:0,y:1.2,z:-.8},other={id:2,x:.5,y:1.4,z:-.8};
const sample=(t,y=0,opts={})=>({fresh:true,closed:true,held:false,world:hold,localY:y,stamp:t,...opts});
test('only a closed fresh hand near a virtual hold latches',()=>{
 const s=createClimb();
 assert.equal(updateClimb(s,0,sample(100,0,{world:{x:2,y:1.2,z:-.8}}),[hold],100),false);
 assert.equal(updateClimb(s,0,sample(150,0,{closed:false}),[hold],150),false);
 assert.ok(updateClimb(s,0,sample(200),[hold],200));assert.equal(climbAnchor(s,0,200),hold);
 assert.equal(consumeClimb(s,200,.02),0);
});
test('a small downward pull earns finite upward movement but holding still cannot repeat',()=>{
 const s=createClimb();updateClimb(s,0,sample(100),[hold],100);
 updateClimb(s,0,sample(140,-.12),[hold],140);let height=0;
 for(let t=140;t<350;t+=10){if(t%30===20)updateClimb(s,0,sample(t,-.12),[hold],t);height+=consumeClimb(s,t,.01);}
 assert.ok(height>.25&&height<.30);assert.equal(consumeClimb(s,350,.02),0);
 updateClimb(s,0,sample(380,0),[hold],380);assert.equal(consumeClimb(s,380,.02),0);
});
test('second hand needs a distinct hold; opening or tracking loss unanchors',()=>{
 const s=createClimb();updateClimb(s,0,sample(100),[hold,other],100);
 assert.equal(updateClimb(s,1,sample(120),[hold,other],120),false);
 assert.ok(updateClimb(s,1,sample(150,0,{world:other}),[hold,other],150));
 updateClimb(s,0,sample(180,0,{closed:false}),[hold,other],180);
 assert.equal(climbAnchor(s,0,180),null);assert.equal(climbing(s,180),true);
 assert.equal(climbing(s,500),false);
 resetClimb(s);assert.equal(climbing(s,500),false);
});
test('climbing cap limits actual rise and forced release requires reopening the fist',()=>{
 const s=createClimb();updateClimb(s,0,sample(100),[hold],100);updateClimb(s,0,sample(140,-.29),[hold],140);
 assert.equal(consumeClimb(s,140,.1,.025),.025);
 releaseClimb(s,0,true);assert.equal(updateClimb(s,0,sample(200),[hold],200),false);
 updateClimb(s,0,sample(220,0,{closed:false}),[hold],220);assert.ok(updateClimb(s,0,sample(250),[hold],250));
});
import {roomWallHolds} from '../climb-core.js';
test('ordinary room walls expose only nearby virtual grip points above the floor',()=>{
 assert.deepEqual(roomWallHolds({x:0,y:1,z:0}),[]);
 const [h]=roomWallHolds({x:14.72,y:1.3,z:2});assert.equal(h.x,14.86);assert.equal(h.y,1.3);assert.equal(h.z,2);
 assert.deepEqual(roomWallHolds({x:14.8,y:.1,z:2}),[]);
});
