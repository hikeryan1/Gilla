import test from 'node:test';
import assert from 'node:assert/strict';
import {assignHands,createHandIdentity,armElbow,adaptivePoint,stableGrip,faceSignal,headRate,strokeSpeed,predictPoint,createClapState,updateClap,visibleHandPoint,restingHandTarget,armSteering,worldPalmMetrics,metricHandPoints} from '../tracking-core.js';
const hand=(x,y=.5)=>Array.from({length:21},(_,i)=>({x:x+i*.001,y:y+i*.002,z:0}));
const previous=[null,null];
test('one hand needs neither face nor shoulders',()=>{
 const left=hand(.76),right=hand(.24);
 assert.equal(assignHands([left],[{label:'Right',score:.98}],previous,100)[0],left);
 assert.equal(assignHands([right],[{label:'Left',score:.98}],previous,100)[1],right);
 assert.deepEqual(assignHands([],[],previous,100),[null,null]);
});
test('hand assignment is independent of detection order and short label flicker',()=>{
 const left=hand(.72),right=hand(.25),old=[{point:left[0],time:100},{point:right[0],time:100}];
 const newLeft=hand(.70),newRight=hand(.26);
 assert.deepEqual(assignHands([newRight,newLeft],[{label:'Left',score:.99},{label:'Right',score:.99}],old,150),[newLeft,newRight]);
 assert.deepEqual(assignHands([newRight,newLeft],[{label:'Right',score:.99},{label:'Left',score:.99}],old,150),[newLeft,newRight]);
});
test('very small tracking noise is suppressed and purposeful motion converges',()=>{
 const origin={x:0,y:0,z:-1.12};
 assert.deepEqual(adaptivePoint(origin,{...origin,x:.002},.033),origin);
 let point=origin;
 for(let n=0;n<30;n++)point=adaptivePoint(point,{x:1,y:.2,z:-1.7},.033);
 assert.ok(point.x>.95&&point.z< -1.65);
});
test('grip changes require sustained detections',()=>{
 const state={candidate:false,value:false,since:0,samples:0};
 assert.equal(stableGrip(state,true,100),false);
 assert.equal(stableGrip(state,false,120),false);
 assert.equal(stableGrip(state,true,140),false);
 assert.equal(stableGrip(state,true,185),true);
 assert.equal(stableGrip(state,false,210),true);
 assert.equal(stableGrip(state,false,250),false);
});
test('head neutral is stable, either turn direction produces steering, missing face is neutral',()=>{
 const f=[{x:.4,y:.4},{x:.6,y:.4},{x:.5,y:.52}];
 const base=faceSignal(f);
 assert.deepEqual(headRate(base,base),{yaw:0,pitch:0});
 const a=faceSignal([f[0],f[1],{x:.55,y:.52}]);
 const b=faceSignal([f[0],f[1],{x:.45,y:.52}]);
 assert.ok(headRate(a,base).yaw>0);assert.ok(headRate(b,base).yaw<0);
 assert.deepEqual(headRate(null,base),{yaw:0,pitch:0});
});
test('stroke speed is frame-rate independent and does not move on return or no motion',()=>{
 const a={x:0,y:0,z:-1.5};
 const slow=strokeSpeed(a,{...a,z:-1.4},.1),fast=strokeSpeed(a,{...a,z:-1.45},.05);
 assert.ok(Math.abs(slow-fast)<1e-8&&slow>0);
 assert.equal(strokeSpeed(a,{...a,z:-1.6},.1),0);
 assert.equal(strokeSpeed(a,a,.1),0);
 assert.equal(strokeSpeed(a,{...a,y:-.16},.1)>0,true);
});

test('latency compensation is bounded even during fast movement',()=>{
 const p={x:1,y:0,z:-1},v={x:10,y:-10,z:10};const next=predictPoint(p,v,.5);
 assert.ok(Math.hypot(next.x-p.x,next.y-p.y,next.z-p.z)<=.130001);
 assert.deepEqual(predictPoint(p,v,0),p);
});
const palm=(x,y=.5,open=true,depth=-1.1)=>({x,y,size:.10,open,depth});
test('clap counts once when two open palms rapidly converge',()=>{
 const s=createClapState(),aspect=1;
 assert.equal(updateClap(s,palm(.25),palm(.75),100,aspect).clapped,false);
 assert.equal(updateClap(s,palm(.40),palm(.60),180,aspect).clapped,false);
 assert.equal(updateClap(s,palm(.46),palm(.54),225,aspect).clapped,true);
 assert.equal(updateClap(s,palm(.47),palm(.53),260,aspect).clapped,false);
 assert.equal(s.count,1);
 updateClap(s,palm(.2),palm(.8),500,aspect);
 assert.equal(updateClap(s,palm(.46),palm(.54),575,aspect).clapped,true);
 assert.equal(s.count,2);
});
test('occlusion cannot complete a clap even after recent converging, close palms',()=>{
 const s=createClapState();
 updateClap(s,palm(.25),palm(.75),100,1);
 updateClap(s,palm(.40),palm(.60),150,1);
 updateClap(s,palm(.425),palm(.575),195,1);
 const r=updateClap(s,palm(.48),null,235,1);
 assert.equal(r.clapped,false);assert.equal(r.estimated,false);
 assert.equal(updateClap(s,null,null,255,1).clapped,false);
});
test('single hand, unrelated overlap, and separate depths do not trigger claps',()=>{
 const s=createClapState();
 assert.equal(updateClap(s,palm(.5),null,100,1).clapped,false);
 updateClap(s,palm(.2),palm(.8),200,1);
 assert.equal(updateClap(s,null,palm(.75),240,1).clapped,false);
 assert.equal(updateClap(s,palm(.47,.5,true,-.6),palm(.53,.5,true,-2),400,1).clapped,false);
});

test('reversed classifier labels cannot cross arms at initial acquisition',()=>{
 const state=createHandIdentity(),left=hand(.76),right=hand(.24);
 const slots=assignHands([right,left],[{label:'Right',score:.99},{label:'Left',score:.99}],previous,100,state);
 assert.deepEqual(slots,[left,right]);
 assert.deepEqual(state.labels,['Left','Right']);
 assert.equal(assignHands([left],[{label:'Left',score:.99}],previous,100,createHandIdentity())[0],left);
 assert.equal(assignHands([right],[{label:'Right',score:.99}],previous,100,createHandIdentity())[1],right);
});
test('learned identities remain stable through a deliberate crossing near the center',()=>{
 const state=createHandIdentity();
 assignHands([hand(.7),hand(.3)],[{label:'Left',score:.99},{label:'Right',score:.99}],previous,100,state);
 const prior=[{point:{x:.53,y:.5},velocity:{x:-1,y:0},time:160},{point:{x:.47,y:.5},velocity:{x:1,y:0},time:160}];
 const l=hand(.45),r=hand(.55);
 assert.deepEqual(assignHands([r,l],[{label:'Right',score:.99},{label:'Left',score:.99}],prior,240,state),[l,r]);
});
test('two elbow joints stay on their original side even when wrists meet or cross',()=>{
 for(const x of [-.5,0,.5]){
  assert.ok(armElbow(-1,{x:-.37,y:-.47,z:.06},{x,y:-.2,z:-1.4}).x<-.25);
  assert.ok(armElbow(1,{x:.37,y:-.47,z:.06},{x,y:-.2,z:-1.4}).x>.25);
 }
});

test('untracked arms have a resting pose and transition continuously after a brief gap',()=>{
 const target={x:-1.2,y:.1,z:-2};
 assert.deepEqual(restingHandTarget(-1,target,110,true),target);
 const mid=restingHandTarget(-1,target,480,false);
 assert.ok(mid.x>-1.2&&mid.x<-.47);
 assert.deepEqual(restingHandTarget(-1,target,2000,false),{x:-.47,y:-.48,z:-1.04});
 assert.deepEqual(restingHandTarget(1,null,Infinity,false),{x:.47,y:-.48,z:-1.04});
});
test('viewport bounds keep hand targets in front and inside the visible field',()=>{
 const p=visibleHandPoint({x:3,y:-3,z:-.53},.75,71);
 assert.ok(p.x<.30&&p.y>-.4&&p.z<0);
 const valid={x:.3,y:-.2,z:-1.4};
 assert.deepEqual(visibleHandPoint(valid,1.5),valid);
});
const sample=(x,y,nx,ny,open=true,held=false,fresh=true)=>({fresh,open,held,point:{x,y},neutral:{x:nx,y:ny}});
test("arm steering follows the player's intended left/right/up/down shifts",()=>{
 const right=[sample(.2,-.4,-.5,-.4),sample(1.2,-.4,.5,-.4)];
 assert.ok(armSteering(right).yaw<0);
 const left=[sample(-1.1,-.4,-.5,-.4),sample(-.1,-.4,.5,-.4)];
 assert.ok(armSteering(left).yaw>0);
 assert.ok(armSteering([sample(-.5,.2,-.5,-.4),sample(.5,.2,.5,-.4)]).pitch>0);
 assert.ok(armSteering([sample(-.5,-1,-.5,-.4),sample(.5,-1,.5,-.4)]).pitch<0);
 assert.deepEqual(armSteering([sample(-.5,-.4,-.5,-.4),sample(.5,-.4,.5,-.4)]),{yaw:0,pitch:0});
});
test('clapping, lost tracking and holding objects do not turn the camera',()=>{
 assert.deepEqual(armSteering([sample(-.03,-.4,-.5,-.4),sample(.03,-.4,.5,-.4)]),{yaw:0,pitch:0});
 assert.deepEqual(armSteering([sample(.2,-.4,-.5,-.4,true,true),sample(1.2,-.4,.5,-.4)]),{yaw:0,pitch:0});
 assert.deepEqual(armSteering([sample(.4,-.4,-.5,-.4,true,false,false)]),{yaw:0,pitch:0});
 assert.ok(armSteering([sample(1.2,-.4,.5,-.4)]).yaw<0);
 assert.ok(armSteering([sample(-.5,-.4,-.5,-.4),sample(1.25,-.4,.5,-.4)]).yaw<0);
});
test('3D metric palm landmarks keep plausible finger scale and estimate foreshortening',()=>{
 const world=Array.from({length:21},(_,i)=>({x:(i%4)*.015,y:Math.floor(i/4)*.016,z:i*.002}));
 const metric=worldPalmMetrics(world);assert.ok(metric&&metric.projection>=.58&&metric.projection<=1);
 const shape=metricHandPoints(world);assert.equal(shape.length,21);assert.ok(Math.abs(shape[0].x)+Math.abs(shape[0].y)+Math.abs(shape[0].z)<1e-8);
 assert.equal(metricHandPoints(null),null);
});

test('parallel backward pushes, palm-size changes and one-sided approach do not trigger clap',()=>{
 const s=createClapState();
 updateClap(s,palm(.25),palm(.75),100,1);
 assert.equal(updateClap(s,{...palm(.25),size:.48},{...palm(.75),size:.48},180,1).clapped,false);
 const second=createClapState();
 updateClap(second,palm(.25),palm(.75),100,1);
 assert.equal(updateClap(second,palm(.69),palm(.75),200,1).clapped,false);
 const third=createClapState();
 updateClap(third,palm(.25),palm(.75),100,1);
 assert.equal(updateClap(third,{...palm(.32),size:.075},{...palm(.68),size:.075},180,1).clapped,false);
 assert.equal(updateClap(third,{...palm(.38),size:.055},{...palm(.62),size:.055},250,1).clapped,false);
});
