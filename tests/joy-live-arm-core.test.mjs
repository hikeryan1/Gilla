import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveArm,stepLiveArm,solveLiveArm,constrainLiveWrist} from '../joy-live-arm-core.js';
import {createStableArm} from '../stable-arm-core.js';
import {matchingMarker} from '../joy-arm-pose-core.js';
const lengths={upper:.73,lower:.72},sh={x:-.31,y:1.13,z:.06},rest={x:-.4,y:.8,z:-.66};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const marker=(x,y,t)=>({x,y,t,area:.02,visible:true});
const base={shoulder:sh,lengths,rest,dt:1/60,cameraOn:true,side:-1};
test('closest valid marker frame matches the pose capture, not the latest scan',()=>{
 const history=[marker(.24,.5,85),marker(.28,.5,103),marker(.8,.3,190)];
 assert.equal(matchingMarker(history,100).t,103);
 assert.equal(matchingMarker(history,300),null);
});
test('fast marker motion updates within two render frames and does not spuriously bend an extended wrist',()=>{
 const s=createLiveArm(),a={x:-1.42,y:1.27,z:-.55},b={x:.65,y:1.55,z:-.90};
 const step=(target,t)=>stepLiveArm(s,{...base,marker:marker(.35,.4,t),markerTarget:target,now:t});
 const initial=step(a,100),wanted=constrainLiveWrist(sh,b,lengths);
 const before=dist(initial.target,wanted),first=step(b,116),err=dist(first.target,wanted),second=step(b,132);
 assert.ok(err<before*.40);assert.ok(dist(second.target,wanted)<before*.14);
 assert.ok(dist(second.target,sh)>.92);
});
test('when the pose model drops out, observed tag motion continues from the calibrated wrist',()=>{
 const s=createLiveArm(),m=marker(.62,.39,100),obs={aspect:1.5,xSign:-1,scale:2.5,facing:'user'};
 const goal={target:{x:-.48,y:1.25,z:-.65},upper:{x:-.5,y:-.7,z:-.2},marker:m,observation:obs,t:100};
 const a=stepLiveArm(s,{...base,goal,marker:m,now:100});
 const same=stepLiveArm(s,{...base,marker:marker(.62,.39,116),markerTarget:{x:-1,y:1,z:-1},now:116});
 assert.equal(same.source,'marker-assisted');assert.ok(dist(a.target,same.target)<.001);
 const b=stepLiveArm(s,{...base,marker:marker(.77,.49,132),markerTarget:rest,now:132});
 assert.ok(dist(b.target,a.target)>.25);
 const held=stepLiveArm(s,{...base,marker:null,now:160});
 assert.equal(held.source,'held');assert.ok(dist(held.target,b.target)<.001);
 // Remains steady on a long occlusion; no uncontrolled prediction.
 for(let i=0;i<60;i++)stepLiveArm(s,{...base,marker:null,now:200+i*16});
 assert.ok(dist(s.target,held.target)<.001);
});
test('tracked arm solver prevents extreme folding and preserves both bone lengths during fast crossing',()=>{
 const ik=createStableArm(lengths);
 for(let i=0;i<120;i++){
  const t=i*Math.PI/30,p={x:Math.sin(t)*1.45,y:1.13+.8*Math.cos(t),z:-.32-.4*Math.sin(t*2)};
  const solved=solveLiveArm(ik,sh,p,{x:-.6,y:-.4,z:-.3},1/60,-1,true);
  assert.ok(Math.abs(dist(solved.shoulder,solved.elbow)-.73)<1e-7);
  assert.ok(Math.abs(dist(solved.elbow,solved.wrist)-.72)<1e-7);
  assert.ok(dist(solved.shoulder,solved.wrist)>=1.45*.245-1e-7);
  assert.ok(dist(solved.shoulder,solved.wrist)<=1.45);
 }
 const close=solveLiveArm(ik,sh,sh,{x:-1,y:0,z:0},1/60,-1,true);
 assert.ok(dist(close.shoulder,close.wrist)>.34);
});
test('a straight wrist keeps a stable bend plane when a noisy landmark reverses the elbow hint',()=>{
 const ik=createStableArm(lengths),w={x:sh.x-1.447,y:sh.y,z:sh.z};
 const a=solveLiveArm(ik,sh,w,{x:0,y:-1,z:0},1/60,-1,true);
 const b=solveLiveArm(ik,sh,w,{x:0,y:1,z:0},1/60,-1,true);
 assert.ok(dist(a.elbow,b.elbow)<.02);
});
