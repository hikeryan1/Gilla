import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wristDrivenArm} from '../arm-rig-core.js';
import {recordThrowMotion,measuredThrowVelocity} from '../interaction-core.js';
const v=(x,y,z)=>({x,y,z}),d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
test('tracked wrist remains exact with fixed shoulders, bone lengths and elbow plane',()=>{
 const shoulder=v(-.37,-.55,-.64),target=v(-.15,-.25,-1.5);
 const r=wristDrivenArm(shoulder,target,{upper:v(-.5,-.7,-.4)},.58,.54);
 assert.deepEqual(r.shoulder,shoulder);assert.ok(d(r.wrist,target)<1e-8);
 assert.ok(Math.abs(d(r.elbow,shoulder)-.58)<1e-8);assert.ok(Math.abs(d(r.elbow,r.wrist)-.54)<1e-8);
});
test('cross-body, raised and forward wrist constraints solve without distortion',()=>{
 const s=v(-.37,-.55,-.64);
 for(const target of [v(.2,-.3,-1),v(-.3,.32,-.98),v(-.37,-.55,-1.76)]){
  const r=wristDrivenArm(s,target,{upper:v(-.4,-.7,-.2)});
  assert.ok(d(r.wrist,target)<.002);assert.ok(Math.abs(d(r.elbow,s)-.58)<1e-7);
  assert.ok(Math.abs(d(r.elbow,r.wrist)-.54)<1e-7);
 }
});
test('forward reach followed by opening keeps the measured launch velocity',()=>{
 const a=[];
 for(const [t,z] of [[100,-1],[135,-1.09],[170,-1.25],[205,-1.4],[240,-1.4],[275,-1.4]])recordThrowMotion(a,v(0,0,z),t);
 const speed=measuredThrowVelocity(a,285);assert.ok(speed.z<-3&&speed.z>=-9,'z '+speed.z);
 assert.equal(speed.x,0);assert.equal(measuredThrowVelocity(a,600).z,0);
});
test('stationary opening is a drop, not a throw',()=>{
 const a=[];for(let t=0;t<300;t+=30)recordThrowMotion(a,v(.01*Math.sin(t),0,-1),t);
 assert.deepEqual(measuredThrowVelocity(a,300),v(0,0,0));
});
test('high-confidence straight arm keeps an almost straight elbow when depth is underestimated',()=>{
 const shoulder=v(-.37,-.55,-.64),target=v(-.37,-.55,-1.52);
 const r=wristDrivenArm(shoulder,target,{upper:v(0,0,-1),straight:true});
 assert.ok(d(r.wrist,shoulder)>1.119);assert.ok(Math.abs(d(shoulder,r.elbow)-.58)<1e-8);
});
