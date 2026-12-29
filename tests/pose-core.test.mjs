import test from 'node:test';
import assert from 'node:assert/strict';
import {createBodyState,updateBody,getJoint,calibrateBody,armPoseSignal,bodyArm,poseSteering,poseHandSlots,mapBodyPoint} from '../pose-core.js';
const p=(x,y,z=0,visibility=1)=>({x,y,z,visibility});
function skeleton(){
 const l=Array.from({length:33},()=>p(.5,.5,0,0));
 Object.assign(l,{0:p(.5,.23),11:p(.66,.40),12:p(.34,.40),13:p(.74,.56,-.04),14:p(.26,.56,-.04),15:p(.75,.72,-.12),16:p(.25,.72,-.12),23:p(.60,.75),24:p(.40,.75),25:p(.60,.87),26:p(.40,.87),27:p(.60,.98),28:p(.40,.98)});
 return l;
}
function frame(s,l,t){return updateBody(s,l,null,t,4/3);}
function sample(s,i,t){return {...armPoseSignal(s,i,t),wrist:getJoint(s,i?16:15,t)};}
function handAt(x,y){return Array.from({length:21},()=>p(x,y));}
test('full-body 33 slots and confidence gate lower limbs',()=>{const s=frame(createBodyState(),skeleton(),100);assert.equal(s.points.length,33);assert.ok(getJoint(s,27,100));assert.equal(getJoint(s,31,100),null);assert.ok(bodyArm(s,0,100));});
test('calibration follows translation and changes in distance without turning',()=>{
 const s=createBodyState(),l=skeleton();frame(s,l,100);for(let k=1;k<=12;k++){const factor=1+k*.02;const moved=l.map(q=>({...q,x:.52+(q.x-.5)*factor,y:.44+(q.y-.4)*factor}));frame(s,moved,100+k*60);}
 const rates=poseSteering([sample(s,0,820),sample(s,1,820)]);
 assert.ok(Math.abs(rates.yaw)<.08);assert.ok(Math.abs(rates.pitch)<.08,JSON.stringify(rates));assert.ok(s.frame.span>.47);
});
test('one measured forearm reliably steers right and up, neutral stops',()=>{
 const s=createBodyState(),l=skeleton();frame(s,l,100);const next=l.map(q=>({...q}));next[13]=p(.54,.52,-.1);next[15]=p(.39,.42,-.2);
 for(let k=1;k<=4;k++)frame(s,next,100+k*45);
 const r=poseSteering([sample(s,0,280),sample(s,1,280)]);assert.ok(r.yaw<-.5,JSON.stringify(r));assert.ok(r.pitch>.3);assert.equal(calibrateBody(s,280),2);
 assert.deepEqual(poseSteering([sample(s,0,280),sample(s,1,280)]),{yaw:0,pitch:0});
});
test('held objects and clapping do not trigger camera',()=>{
 const a={fresh:true,signal:{x:1,y:1},neutral:{x:0,y:0},held:true};
 assert.deepEqual(poseSteering([a]),{yaw:0,pitch:0});
 assert.deepEqual(poseSteering([{...a,held:false,wrist:p(.49,.5)},{...a,held:false,wrist:p(.51,.5)}]),{yaw:0,pitch:0});
});
test('reliable wrist anchors follow crossed anatomical arms',()=>{
 const s=createBodyState(),l=skeleton();l[15]=p(.22,.53);l[16]=p(.79,.54);frame(s,l,100);
 const left=handAt(.22,.53),right=handAt(.79,.54);
 assert.deepEqual(poseHandSlots([right,left],s,100),[left,right]);
 assert.deepEqual(poseHandSlots([left],s,100),[left,null]);
});
test('missing body points disable steering but preserve short visual hold',()=>{
 const s=frame(createBodyState(),skeleton(),100);frame(s,[],160);
 assert.equal(armPoseSignal(s,0,160),null);assert.ok(bodyArm(s,0,160));assert.equal(bodyArm(s,0,850),null);assert.equal(getJoint(s,15,850),null);
});
test('sustained intentional turn never calibrates itself away',()=>{
 const s=createBodyState(),l=skeleton();frame(s,l,100);const m=l.map(q=>({...q}));m[13]=p(.51,.56);m[15]=p(.30,.71);
 for(let i=1;i<70;i++)frame(s,m,100+i*60);
 assert.ok(poseSteering([sample(s,0,4240)]).yaw<-.5);
});
test('body-relative wrist mapping accounts for user changing screen position and distance',()=>{
 const s=frame(createBodyState(),skeleton(),100),a=mapBodyPoint(s.frame,s.points[15],null);
 const l=skeleton().map(q=>({...q,x:.56+(q.x-.5)*.75,y:.36+(q.y-.4)*.75}));
 const b=frame(createBodyState(),l,100),v=mapBodyPoint(b.frame,b.points[15],null);
 assert.ok(Math.abs(a.x-v.x)<.01);assert.ok(Math.abs(a.y-v.y)<.01);
});
