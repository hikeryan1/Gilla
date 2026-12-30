import test from 'node:test';
import assert from 'node:assert/strict';
import {createMotionPredictor,updateMotionPredictor,predictMotion,updatePalmCalibration} from '../adaptive-motion-core.js';
const p=(x,y=0,z=0)=>({x,y,z});
test('consistent hand movement receives a bounded predictive lead',()=>{
 const s=createMotionPredictor();for(let i=0;i<4;i++)updateMotionPredictor(s,p(i*.05),100+i*30);
 const base=p(.15),d=predictMotion(s,base,220,.04);assert.ok(d.x>base.x&&d.x-base.x<=.040001);
});
test('a reversal, still hand, missing frame and stale result do not extrapolate',()=>{
 const s=createMotionPredictor();for(let i=0;i<4;i++)updateMotionPredictor(s,p(i*.05),100+i*30);
 updateMotionPredictor(s,p(.08),220);assert.deepEqual(predictMotion(s,p(.08),250),p(.08));
 updateMotionPredictor(s,p(.08),250);assert.deepEqual(predictMotion(s,p(.08),280),p(.08));
 assert.deepEqual(predictMotion(s,p(.08),600),p(.08));
});
test('auto calibration follows camera scale but retains an intentional forward reach',()=>{
 const s={};assert.equal(updatePalmCalibration(s,.08,.4,100),.08);
 assert.ok(Math.abs(updatePalmCalibration(s,.064,.32,150)-.064)<1e-8);
 assert.equal(updatePalmCalibration(s,.085,.32,180),.064);
 assert.equal(updatePalmCalibration(s,.09,.35,220,false),.064);
});
