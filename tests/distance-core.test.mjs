import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDistanceState,rememberPose,detectionRegion,restoreDetection,restorePoints,pixelRegion,isFullFrame} from '../distance-core.js';
function pose(scale=.3){
 const p=Array.from({length:33},()=>({x:0,y:0,z:0,visibility:0}));
 const v=(x,y)=>({x:.5+(x-.5)*scale,y:.5+(y-.5)*scale,z:0,visibility:.95});
 Object.assign(p,{0:v(.5,.08),11:v(.35,.25),12:v(.65,.25),13:v(.28,.4),14:v(.72,.4),15:v(.25,.55),16:v(.75,.55),23:v(.43,.55),24:v(.57,.55),25:v(.43,.75),26:v(.57,.75),27:v(.43,.95),28:v(.57,.95)});
 return p;
}
test('far pose and hands get a tighter source crop that contains hips, knees and wrists',()=>{
 const s=createDistanceState(),p=pose();assert.ok(rememberPose(s,p,100,4/3));assert.equal(s.distant,true);
 for(const kind of ['pose','hand']){
  const r=detectionRegion(s,kind,110,kind==='pose'?4:2);
  assert.ok(r.w<.65&&r.h<.8,JSON.stringify(r));
  for(const i of (kind==='pose'?[23,24,25,26]:[15,16])){assert.ok(p[i].x>=r.x&&p[i].x<=r.x+r.w&&p[i].y>=r.y&&p[i].y<=r.y+r.h);}
 }
});
test('normal size uses full frame; stale location falls back to search',()=>{
 const s=createDistanceState();rememberPose(s,pose(1),100,4/3);assert.ok(isFullFrame(detectionRegion(s,'hand',150,2)));
 assert.ok(isFullFrame(detectionRegion(s,'hand',1000,0)));
});
test('when no pose is found alternate full and center search',()=>{
 const s=createDistanceState();assert.ok(isFullFrame(detectionRegion(s,'pose',100,0)));
 assert.ok(!isFullFrame(detectionRegion(s,'pose',140,0)));
 assert.ok(isFullFrame(detectionRegion(s,'pose',650,0)));
});
test('missing hands periodically reacquire full frame',()=>{
 const s=createDistanceState();rememberPose(s,pose(),100,4/3);
 assert.ok(isFullFrame(detectionRegion(s,'hand',100,0)));
 assert.ok(!isFullFrame(detectionRegion(s,'hand',150,0)));
 rememberPose(s,pose(),950,4/3);assert.ok(isFullFrame(detectionRegion(s,'hand',950,0)));
});
test('remapping cropped image coordinates preserves metric world data and sensor position',()=>{
 const r=pixelRegion({x:.2,y:.3,w:.4,h:.5},1920,1080).region;
 const lm=[{x:.5,y:.2,z:.1,visibility:.8}];
 const world=[{x:1,y:2,z:3}];
 const x=restoreDetection('pose',{landmarks:lm,world},r);
 assert.ok(Math.abs(x.landmarks[0].x-.4)<.001);assert.ok(Math.abs(x.landmarks[0].y-.4)<.001);assert.ok(Math.abs(x.landmarks[0].z-.04)<.001);assert.equal(x.world,world);
 assert.deepEqual(restoreDetection('hand',{multiHandLandmarks:[lm],multiHandWorldLandmarks:[world]},r).multiHandLandmarks,[restorePoints(lm,r)]);
});
test('head outside the frame is not required for torso and leg framing',()=>{
 const s=createDistanceState(),p=pose();for(let i=0;i<=10;i++)p[i]={x:.5,y:-.1,z:0,visibility:0};
 assert.ok(rememberPose(s,p,100,4/3));assert.ok(s.distant);
 const r=detectionRegion(s,'pose',120,4);assert.ok(!isFullFrame(r));
 for(const i of [23,24,25,26])assert.ok(p[i].y>=r.y&&p[i].y<=r.y+r.h);
});
