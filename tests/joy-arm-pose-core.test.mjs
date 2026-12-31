import test from 'node:test';
import assert from 'node:assert/strict';
import {observedArms,fusedArmGoal,freshArm} from '../joy-arm-pose-core.js';
import {createStableArm,solveStableArm} from '../stable-arm-core.js';
const lengths={upper:.73,lower:.72},sh={x:-.31,y:1.13,z:.06};
const p=(x,y,z,visibility=1)=>({x,y,z,visibility,presence:visibility});
function sample(bent=false,stamp=100){
 const landmarks=Array(33).fill(null),world=Array(33).fill(null);
 landmarks[11]=p(.63,.35,0);landmarks[12]=p(.37,.35,0);
 world[11]=p(.16,0,0);world[12]=p(-.16,0,0);
 landmarks[13]=p(.74,.48,-.06);world[13]=p(.36,.18,-.08);
 landmarks[15]=bent?p(.64,.38,-.17):p(.85,.61,-.12);
 world[15]=bent?p(.18,.02,-.23):p(.56,.36,-.16);
 landmarks[14]=p(.26,.48,-.06);world[14]=p(-.36,.18,-.08);
 landmarks[16]=p(.15,.61,-.12);world[16]=p(-.56,.36,-.16);
 return {landmarks,world,timestamp:stamp};
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
test('anatomical elbow flexion determines the virtual wrist reach, not a forced straight arm',()=>{
 const straight=observedArms(sample()).left,bent=observedArms(sample(true)).left;
 const a=fusedArmGoal(straight,null,sh,lengths,120),b=fusedArmGoal(bent,null,sh,lengths,120);
 assert.ok(a.reach>1.40);assert.ok(b.reach<.85);assert.ok(a.reach>b.reach+.5);
 const solved=solveStableArm(createStableArm(lengths),sh,b.target,b.upper,1/30,-1);
 assert.ok(Math.abs(dist(solved.shoulder,solved.elbow)-lengths.upper)<1e-7);
 assert.ok(Math.abs(dist(solved.elbow,solved.wrist)-lengths.lower)<1e-7);
 assert.ok(Math.abs(dist(sh,b.target)-b.reach)<1e-7);
});
test('left and right remain anatomical under crossing and coordinate mirroring',()=>{
 const s=sample();
 const a=observedArms(s,{facing:'user'}),b=observedArms(s,{facing:'environment'}),c=observedArms(s,{facing:'environment',flip:true});
 assert.ok(a.left.upper.x<0&&a.right.upper.x>0);
 assert.equal(a.left.upper.x,-b.left.upper.x);assert.equal(a.left.upper.x,c.left.upper.x);
 s.landmarks[15]=p(.28,.48,-.12);s.world[15]=p(-.02,.18,-.32);
 assert.ok(observedArms(s).left);assert.ok(observedArms(s).right);
});
test('a fresh marker refines a nearby wrist direction without lengthening a bent arm',()=>{
 const obs=observedArms(sample(true)).left;
 const a=fusedArmGoal(obs,null,sh,lengths,120),b=fusedArmGoal(obs,{x:.66,y:.31,visible:true,t:120},sh,lengths,120);
 assert.ok(b);assert.ok(dist(a.target,b.target)>.025);assert.ok(Math.abs(a.reach-b.reach)<1e-9);
 assert.equal(fusedArmGoal(obs,{x:.15,y:.1,visible:true,t:120},sh,lengths,120),null);
});
test('occluded or stale joint estimates do not replace the matching controller',()=>{
 const s=sample();s.landmarks[13].visibility=.1;const a=observedArms(s);
 assert.equal(a.left,null);assert.ok(a.right);
 assert.equal(freshArm(a.right,411),false);
 assert.equal(fusedArmGoal(a.right,null,sh,lengths,411),null);
 const t=sample();t.world=[];assert.equal(observedArms(t).left.metric,false);
});
test('a timestamp-matched marker keeps new large wrist motion instead of rejecting an older AI frame',()=>{
 const obs=observedArms(sample(true,100)).left;
 const matched={x:.64,y:.38,t:100,visible:true,area:.02};
 const current={x:.92,y:.64,t:185,visible:true,area:.02};
 const a=fusedArmGoal(obs,matched,sh,lengths,185,matched),b=fusedArmGoal(obs,current,sh,lengths,185,matched);
 assert.ok(a&&b);assert.ok(dist(a.target,b.target)>.55);
 // An actually conflicting simultaneous identity still fails safely.
 assert.equal(fusedArmGoal(obs,current,sh,lengths,185,{...current,t:100}),null);
});
test('the visible shoulder and elbow plus a matching tag can supply an occluded wrist',()=>{
 const s=sample(true);s.landmarks[15].visibility=.08;
 const arm=observedArms(s,{markerRefs:{left:{x:.64,y:.38,visible:true,t:100}}}).left;
 assert.ok(arm);assert.equal(arm.wristAssisted,true);
 assert.equal(arm.metric,false);
 assert.equal(observedArms(s,{markerRefs:{left:{x:.64,y:.38,visible:true,t:300}}}).left,null);
});
