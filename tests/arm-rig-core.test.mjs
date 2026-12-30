import {test} from 'node:test';
import assert from 'node:assert/strict';
import {retargetElbow,measuredArmTriangle,armDirections,articulatedArm} from '../arm-rig-core.js';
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

test('straight overhead arm remains vertically straight with two fixed-length segments',()=>{
 const rig=articulatedArm(p(-.37,-.5,-.58),armDirections([p(0,0),p(0,.3),p(0,.6)]));
 assert.ok(rig.wrist.y>.60);assert.equal(rig.wrist.x,rig.shoulder.x);assert.equal(rig.elbow.x,rig.shoulder.x);
 assert.ok(Math.abs(rig.elbow.y-rig.shoulder.y-.58)<1e-6);
 assert.ok(Math.abs(rig.wrist.y-rig.elbow.y-.54)<1e-6);
});
test('extended side, forward and bent arm positions preserve actual bone directions',()=>{
 for(const points of [[p(0,0),p(.3,0),p(.6,0)],[p(0,0),p(0,0,-.3),p(0,0,-.6)],[p(0,0),p(0,.3),p(.3,.3)]]){
  const rig=articulatedArm(p(0,0),armDirections(points));
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  assert.ok(Math.abs(d(rig.shoulder,rig.elbow)-.58)<1e-6);
  assert.ok(Math.abs(d(rig.elbow,rig.wrist)-.54)<1e-6);
  if(points[2].z<0)assert.ok(rig.wrist.z<-1);
  else if(points[2].y>.1)assert.ok(rig.wrist.y>.5&&rig.wrist.x>.5);
  else assert.ok(rig.wrist.x>1);
 }
});
test('clear straight screen silhouette suppresses a moderate erroneous depth bend',()=>{
 const image=[p(0,0),p(.25,0),p(.50,0)],world=[p(0,0,0),p(.25,0,.11),p(.50,0,0)];
 const d=armDirections(world,image);assert.equal(d.straight,true);assert.deepEqual(d.upper,d.lower);
});
test('foreshortened forward reach preserves straight depth extension',()=>{
 const d=armDirections([p(0,0,0),p(.09,0,-.30),p(0,0,-.60)],[p(0,0),p(.03,0),p(.015,0)]);
 assert.equal(d.straight,true);assert.ok(d.upper.z<-.99);assert.deepEqual(d.upper,d.lower);
});

test('first-person rig keeps resting, lowered and rearward wrists visible without stretching',async()=>{
 const {fitVisibleArm}=await import('../arm-rig-core.js');
 for(const aspect of [.6,1.33,1.8])for(const dir of [p(0,-1,0),p(1,0,0),p(0,0,1),p(0,1,0),p(0,0,-1)]){
  const rig=articulatedArm(p(.37,-.50,-.58),{upper:dir,lower:dir});
  const fitted=fitVisibleArm(rig,aspect,90);
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  assert.ok(Math.abs(d(fitted.shoulder,fitted.elbow)-.58)<1e-6);
  assert.ok(Math.abs(d(fitted.elbow,fitted.wrist)-.54)<1e-6);
  assert.ok(fitted.wrist.z<-.35);
  assert.deepEqual(fitted.shoulder,rig.shoulder);
  assert.ok(Math.abs(fitted.wrist.x)+.16<=-fitted.wrist.z*aspect*.96+.001);
  assert.ok(Math.abs(fitted.wrist.y)+.16<=-fitted.wrist.z*.96+.001);
 }
});

test('visibility correction never moves shoulder when wrist goes down or sideways',async()=>{const {fitVisibleArm}=await import('../arm-rig-core.js');const shoulder=p(-.37,-.55,-.64);for(const dir of [p(-1,0,0),p(0,-1,0),p(0,0,1),p(0,1,0)]){const r=articulatedArm(shoulder,{upper:dir,lower:dir});assert.deepEqual(fitVisibleArm(r,.8,90).shoulder,shoulder);}});
