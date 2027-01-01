import test from 'node:test';
import assert from 'node:assert/strict';
import {createPadArm,padArmTarget,stepPadArm} from '../joy-pad-arm-core.js';
import {solveLiveArm} from '../joy-live-arm-core.js';
import {createStableArm} from '../stable-arm-core.js';
import {fingerShape} from '../monkey-avatar.js';
const len={upper:.73,lower:.72},sh=side=>({x:side==='left'?-.31:.31,y:1.13,z:.06}),d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),stick=(x,y)=>({x,y,available:true});
test('stick reach changes height and side while remaining within physical arm reach',()=>{
 for(const side of ['left','right']){
  const s=sh(side),neutral=padArmTarget(side,stick(0,0),s,len);
  assert.ok(padArmTarget(side,stick(0,1),s,len).y>neutral.y+.6);
  assert.ok(padArmTarget(side,stick(0,-1),s,len).y<neutral.y-.3);
  for(const x of [-1,-.5,0,.5,1])for(const y of [-1,-.5,0,.5,1]){
   const p=padArmTarget(side,stick(x,y),s,len);
   assert.ok(d(p,s)<=1.45);assert.ok(d(p,s)>=.69*1.45-1e-8);assert.ok(p.x*(side==='left'?-1:1)>.11);
  }
 }
});
test('fast stick changes maintain fixed segment lengths and never collapse the wrist toward the shoulder',()=>{
 for(const side of ['left','right']){
  const s=sh(side),p=createPadArm(),ik=createStableArm(len);
  for(let i=0;i<80;i++){
   const a=stepPadArm(p,{side,stick:stick(Math.sin(i*1.4),Math.cos(i*1.4)),shoulder:s,lengths:len,dt:1/60});
   const solved=solveLiveArm(ik,s,a.target,a.upper,1/60,side==='left'?-1:1,true);
   assert.ok(d(a.target,s)>=.69*1.45-1e-8);
   assert.ok(Math.abs(d(solved.shoulder,solved.elbow)-len.upper)<1e-7);assert.ok(Math.abs(d(solved.elbow,solved.wrist)-len.lower)<1e-7);
   assert.ok(solved.wrist.x*(side==='left'?-1:1)>.1);
  }
 }
});
test('new input begins immediately without snapping or changing the other wrist',()=>{
 const left=createPadArm(),right=createPadArm(),step=(s,side,x,y)=>stepPadArm(s,{side,stick:stick(x,y),shoulder:sh(side),lengths:len,dt:1/60});
 const l=step(left,'left',0,0).target,r=step(right,'right',0,0).target;
 const first=step(left,'left',0,1).target;assert.ok(d(first,l)>.025&&d(first,l)<.09);
 for(let i=0;i<15;i++)step(left,'left',0,1);assert.ok(d(left.target,l)>.65);
 assert.deepEqual(step(right,'right',0,0).target,r);
});
test('realistic fingers retain bone lengths at any grip and splay',()=>{
 for(const c of [0,.25,.5,.75,1]){
  const p=fingerShape(.15,c,.12);
  assert.ok(Math.abs(p.slice(1).reduce((sum,v,i)=>sum+d(v,p[i]),0)-.15)<1e-10);
 }
 const open=fingerShape(.15,.035);assert.ok(open.at(-1).y>-.015);assert.ok(open.at(-1).z<-.145);
});

test('small stick deflections are much gentler than full reach',()=>{
 const side='left',s=sh(side),rest=padArmTarget(side,stick(0,0),s,len);
 const near=padArmTarget(side,stick(.3,.3),s,len),full=padArmTarget(side,stick(1,1),s,len);
 assert.ok(d(near,rest)<.12);assert.ok(d(full,rest)>.5);
});
test('prepared extended hands keep independent aim and can optionally lock straight ahead',()=>{
 const side='right',s=sh(side),opts={prepared:1};
 const ready=padArmTarget(side,stick(0,0),s,len,opts);
 const up=padArmTarget(side,stick(0,1),s,len,opts);
 assert.ok(d(ready,s)>1.27);assert.ok(up.y>ready.y+.6);assert.ok(d(up,s)<=1.45);
 assert.deepEqual(padArmTarget(side,stick(1,1),s,len,{prepared:1,aimPrepared:false}),ready);
});
test('the sensitivity slider changes how fast the hand follows without shrinking its reach',()=>{
 const side='left',s=sh(side),a=createPadArm(),b=createPadArm(),run=(p,response,x,y)=>stepPadArm(p,{side,stick:stick(x,y),shoulder:s,lengths:len,dt:1/60,response}).target;
 const rest=run(a,.4,0,0);run(b,1.2,0,0);
 assert.ok(d(run(a,.4,0,1),rest)<d(run(b,1.2,0,1),rest)*.6);
 for(let i=0;i<100;i++){run(a,.4,0,1);run(b,1.2,0,1);}
 assert.ok(d(a.target,b.target)<.001);
});
