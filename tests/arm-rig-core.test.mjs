import {test} from 'node:test';
import assert from 'node:assert/strict';
import {retargetElbow,measuredArmTriangle} from '../arm-rig-core.js';
const p=(x,y,z=0)=>({x,y,z,visibility:1});
test('straight arm remains on the exact shoulder-wrist line after viewport retarget',()=>{
 const source=[p(0,0),p(.4,0),p(.8,0)];
 const e=retargetElbow(source,p(-.4,-.6,-.2),p(.8,.2,-1.8));
 assert.ok(Math.abs(e.x-.2)<1e-8);assert.ok(Math.abs(e.y+.2)<1e-8);assert.ok(Math.abs(e.z+1)<1e-8);
});
test('bent arm preserves its plane and bends rather than snapping straight',()=>{
 const e=retargetElbow([p(0,0),p(.4,.4),p(.8,0)],p(0,0),p(0,0,-.8));assert.ok(e.y>.35);assert.ok(Math.abs(e.z+.4)<.001);
});
test('near straight arm ignores small pose jitter',()=>{
 const e=retargetElbow([p(0,0),p(.4,.008),p(.8,0)],p(0,0),p(.8,0));assert.equal(e.y,0);
});
test('triangle uses world positions when reliable and falls back to image positions',()=>{
 const image=[p(.2,.3),p(.4,.4),p(.6,.5)],world=[p(0,0),p(.3,0),p(.6,0)];
 assert.equal(measuredArmTriangle(image,world)[1].x,-.3);
 assert.ok(measuredArmTriangle(image,[null,null,null]));
});
