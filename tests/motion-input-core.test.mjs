import {test} from 'node:test';import assert from 'node:assert/strict';
import {motionFrame,motionHandSample,motionPoseSamples} from '../motion-input-core.js';
import {createMotionController,updateMotionController,consumeMotionJump} from '../motion-controller-core.js';
import {packet,decode} from '../pair-core.js';
const aspect=4/3;
const joint=(x,y,z=0)=>({x,y,z,visibility:.98,presence:.98});
function body(span=.24,h=-.3,depth=0){
 const a=Array.from({length:33},()=>joint(.5,.5));
 a[11]=joint(.5+span/(2*aspect),.40);a[12]=joint(.5-span/(2*aspect),.40);
 a[15]=joint(.5+span*.55/aspect,.4-h*span,depth*span/aspect/.46);
 a[16]=joint(.5-span*.55/aspect,.4-h*span,depth*span/aspect/.46);
 return a;
}
function hands(span=.24,h=-.3,size=.10){
 return [1,-1].map(side=>{
  const x=.5+span*.55/aspect*side,y=.4-h*span,r=size*span;
  const a=Array.from({length:21},()=>joint(x,y));a[0]=joint(x,y);
  for(let f=0;f<4;f++)for(let n=0;n<4;n++)a[5+4*f+n]=joint(x+(f-1.5)*r/3/aspect,y-r*(.75+n*.23));
  return a;
 });
}
test('landmark normalization preserves proportional wrist motion when person is close or distant',()=>{
 for(const span of [.25,.055]){
  const pts=body(span,-.35);const f=motionFrame(pts,null,aspect,100);
  const a=motionHandSample(hands(span,-.35)[0],null,f,aspect,100);
  assert.ok(Math.abs(a.height+.35)<1e-7);
  const b=motionHandSample(hands(span,-.35,.08)[0],null,f,aspect,140);
  assert.ok(b.depth>a.depth+.15);
  const p=motionPoseSamples(pts,null,f,aspect,100)[0];assert.ok(Math.abs(a.height-p.height)<1e-7);
 }
});
test('encoded phone observations through real normalization activate ordinary movement and not jumping',()=>{
 const s=createMotionController(),last={};let frame=null;
 for(let i=0;i<6;i++){
  const t=100+i*48,span=.08,h=-.20-i*.055,ps=body(span,h,i*.025);
  const a=decode(packet('pose',{timestamp:t,landmarks:ps,world:[]},i+1,640,480,t+10),last,t+10);
  frame=motionFrame(a.landmarks,a.world,aspect,a.timestamp,frame);
  const bodyPair=motionPoseSamples(a.landmarks,a.world,frame,aspect,a.timestamp);
  updateMotionController(s,'pose',bodyPair,a.timestamp,t+10,{gain:1.8});
  const hs=decode(packet('hand',{timestamp:t+5,multiHandLandmarks:hands(span,h,.1-i*.006),multiHandWorldLandmarks:[],multiHandedness:[]},i+1,640,480,t+15),last,t+15);
  const pair=hs.multiHandLandmarks.map((p,i)=>motionHandSample(p,null,frame,aspect,hs.timestamp,bodyPair[i]));
  updateMotionController(s,'hand',pair,hs.timestamp,t+15,{gain:1.8});
 }
 assert.ok(s.count>=1);assert.ok(s.pending>.5);assert.equal(consumeMotionJump(s,400,true),0);
});
test('calibration fallback cannot turn image height into jump or downward travel',()=>{
 const a=motionHandSample(hands(.20,.4)[0],null,null,aspect,100);
 const b=motionHandSample(hands(.20,-.6)[0],null,null,aspect,140);
 assert.equal(a.calibrated,false);assert.equal(a.height,b.height);assert.ok(Math.abs(a.depth-b.depth)<1e-8);
});
