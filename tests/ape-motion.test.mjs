import test from 'node:test';
import assert from 'node:assert/strict';
import {createRowDrive,updateRowDrive,consumeRowDrive,rowContactMask} from '../row-drive-core.js';
import {createPalmJump,updatePalmJump,consumePalmJump,palmJumpDescending} from '../palm-jump-core.js';
import {APE_ARM_LENGTHS,createStableArm,solveStableArm,trackedArmGoal} from '../stable-arm-core.js';
import {APE_EYE_HEIGHT,apeBodyPose,apeUpperBody} from '../ape-body-core.js';
import {floorWristTarget} from '../ground-push-core.js';
const p=(h,d,x=.4,other={})=>({x,y:h*.74-.43,height:h,depth:d,open:true,relaxed:true,horizontal:false,space:'body',...other});
function run(strokes,gain=1){const s=createRowDrive(),j=createPalmJump();let distance=0;
 strokes.forEach((pair,i)=>{const t=100+i*40;updatePalmJump(j,pair.map(a=>a&&({...a,space:'body'})),t,t);assert.equal(palmJumpDescending(j,t),false);assert.equal(consumePalmJump(j,t),0);updateRowDrive(s,pair,t,t,gain);distance+=consumeRowDrive(s,t,.016);});
 for(let t=100+strokes.length*40;t<100+strokes.length*40+300;t+=16)distance+=consumeRowDrive(s,t,.016);
 return {s,distance};}
test('one relaxed palm drives without exact finger pose or horizontal classification',()=>{
 const r=run([[p(-.25,0),null],[p(-.25,.04),null],[p(-.25,.08),null],[p(-.25,.12),null]]);
 assert.equal(r.s.count,1);assert.ok(r.distance>.15);
});
test('two low hands drive together instead of producing a jump',()=>{
 const a=run([0,.04,.08,.12].map(d=>[p(-.25,d,-.4),p(-.25,d,.4)]));
 assert.equal(a.s.count,2);assert.equal(a.s.lastSide,'both');assert.ok(a.distance>.3);
});
test('pose-only downward virtual-floor stroke works despite unobservable finger angle',()=>{
 const r=run([-.12,-.19,-.27,-.36].map(h=>[p(h,0,-.4,{space:'pose'}),null]));
 assert.equal(r.s.count,1);assert.ok(r.distance>.20);
});
test('pure lateral movement and returning wrists earn no travel',()=>{
 assert.equal(run([0,.07,.14,.21].map(x=>[p(-.3,0,x),p(-.3,0,-x)])).distance,0);
 assert.equal(run([-.45,-.37,-.29,-.2].map(h=>[p(h,0),null])).distance,0);
});
test('raw body depth can recover a stroke when palm-size cue is flat',()=>{
 const r=run([0,.04,.08,.12].map((z,i)=>[p(-.23,0,-.4,{poseDepth:z,poseStamp:100+i*40}),null]));
 assert.ok(r.distance>.15);
});
test('original long-armed creature reaches floor with fixed-length limbs and stable eye height',()=>{
 const eye=APE_EYE_HEIGHT,frame=apeUpperBody(eye),shoulder={...frame.shoulders[0],y:frame.shoulders[0].y+eye};
 const result=floorWristTarget(shoulder,{x:shoulder.x,y:0,z:-.62},0,APE_ARM_LENGTHS.upper+APE_ARM_LENGTHS.lower-.008);
 assert.ok(result&&Math.abs(result.y-.035)<.0001);
 const s=createStableArm(APE_ARM_LENGTHS),solved=solveStableArm(s,shoulder,result,null,.016,-1);
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
 assert.ok(Math.abs(dist(solved.shoulder,solved.elbow)-APE_ARM_LENGTHS.upper)<1e-6);
 assert.ok(Math.abs(dist(solved.elbow,solved.wrist)-APE_ARM_LENGTHS.lower)<1e-6);
 assert.ok(dist(result,solved.wrist)<.005);
 assert.ok(Math.abs(apeBodyPose(eye)[31].y+eye-.055)<.0001);
 const straight=trackedArmGoal(shoulder,{x:-1,y:0,z:-.82},{x:0,y:0,z:0},{upper:{x:-1,y:0,z:0},lower:{x:-1,y:0,z:0}},1,-1,APE_ARM_LENGTHS);
 assert.ok(dist(straight.target,shoulder)>1.12);
});
