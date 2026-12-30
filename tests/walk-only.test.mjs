import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMotionController,resetMotion,updateMotionController,consumeMotion,consumeMotionJump,markVirtualJump,stopMotion} from '../motion-controller-core.js';
const p=(h,d,x=.4,extra={})=>({height:h,depth:d,x,space:'body',calibrated:true,horizontal:true,...extra});
const pair=(h,d=0)=>[p(h,d,-.4),p(h,d,.4)];
const state=()=>createMotionController({walkingOnly:true});
const tick=(s,ps,t,source='hand',extra={})=>updateMotionController(s,source,ps,t,t,{gain:1.8,...extra});
test('walking-only controller never arms or consumes a jump, even through a full high-hand sequence',()=>{
 const s=state();
 for(let t=100;t<=420;t+=40)tick(s,pair(.42),t);
 assert.equal(s.jump.phase,'idle');
 tick(s,pair(.20),460);tick(s,pair(-.24),500);tick(s,pair(-.44),540);
 assert.equal(consumeMotionJump(s,540,true),0);assert.equal(s.pending,0);
 markVirtualJump(s,550);assert.equal(s.jump.phase,'idle');
 resetMotion(s);assert.equal(s.walkingOnly,true);assert.equal(s.jump.phase,'idle');
});
test('small chest-to-waist backward strokes move immediately with either or both hands',()=>{
 for(const hands of [[true,false],[false,true],[true,true]]){
  const s=state();const sample=d=>pair(-.06,d).map((p,i)=>hands[i]?p:null);
  tick(s,sample(0),100);tick(s,sample(.018),132);
  assert.equal(s.count,hands.filter(Boolean).length);
  const first=consumeMotion(s,132,.016);assert.ok(first>0);
  assert.ok(consumeMotion(s,148,.016)>0);
 }
});
test('continuous alternating strokes produce sustained forward walking with no extra gesture',()=>{
 const s=state();let distance=0,moving=0;
 for(let i=0;i<100;i++){
  const t=100+i*16,stroke=(i%16)/16,depth=stroke<.5?stroke*.26:(1-stroke)*.26;
  const second=((i+8)%16)/16,d2=second<.5?second*.26:(1-second)*.26;
  if(i%2===0)tick(s,[p(-.2,depth,-.4),p(-.2,d2,.4)],t);
  const step=consumeMotion(s,t,.016);distance+=step;if(step>0)moving++;
  assert.ok(step<=6.2*.016+1e-8);
 }
 assert.ok(s.count>=8);assert.ok(distance>2);assert.ok(moving>70);
});
test('faster and longer measured pushes increase walking speed and travel',()=>{
 function run(displacement,ms){
  const s=state();tick(s,pair(-.2,0),100);tick(s,pair(-.2,displacement),100+ms);
  const budget=s.pending,first=consumeMotion(s,100+ms,.016);
  return {budget,first};
 }
 const small=run(.03,64),strong=run(.12,32);
 assert.ok(strong.budget>small.budget*2);
 assert.ok(strong.first>small.first);
});
test('stationary noisy hands, claps, raised hands and forward recovery do not walk',()=>{
 const s=state();
 for(let i=0;i<80;i++)tick(s,pair(-.20+.002*Math.sin(i),.003*Math.cos(i)),100+i*33);
 assert.equal(s.count,0);assert.equal(s.pending,0);
 const c=state();for(let i=0;i<5;i++)tick(c,[p(-.3,0,-.4+i*.075),p(-.3,0,.4-i*.075)],100+i*40);
 assert.equal(c.pending,0);
 const r=state();for(let i=0;i<6;i++)tick(r,pair(-.22,.20-i*.025),100+i*40);assert.equal(r.pending,0);
});
test('stale tracking and blocked hands cannot keep walking',()=>{
 const s=state();tick(s,pair(-.25,0),100);tick(s,pair(-.25,.18),150);
 assert.ok(consumeMotion(s,150,.016)>0);assert.equal(consumeMotion(s,400,.016),0);assert.equal(s.pending,0);
 const b=state();tick(b,pair(-.2,0),100,'hand',{blocked:[true,true]});tick(b,pair(-.2,.12),150,'hand',{blocked:[true,true]});
 assert.equal(b.pending,0);
 stopMotion(s);assert.equal(consumeMotion(s,410,.016),0);
});
test('body pose can recover a missing hand and source changes never cause teleporting',()=>{
 const s=state();tick(s,[p(-.3,0,-.4),null],100);
 const pose=(d)=>[p(-.3,d,-.4,{space:'pose'}),null];
 tick(s,pose(1),300,'pose');assert.equal(s.pending,0);
 tick(s,pose(1.08),350,'pose');assert.ok(s.pending>.15);
});
test('pending distance is finite and stops after measured stroke, not endless movement',()=>{
 const s=state();tick(s,pair(-.25,0),100);tick(s,pair(-.25,.12),140);
 const earned=s.pending;let moved=0;
 for(let t=140;t<1200;t+=16){if(t%32===12)tick(s,pair(-.25,.12),t+1);moved+=consumeMotion(s,t,.016);}
 assert.ok(moved>0);assert.ok(moved<=earned+1e-6);assert.equal(s.pending,0);assert.equal(s.speed,0);
});
test('small recovery increments at higher capture rates rearm the next stroke',()=>{
 const s=state();
 const seq=[0,.024,.048,.072,.060,.048,.036,.024,.012,0,.022,.044,.066];
 seq.forEach((d,i)=>tick(s,[p(-.22,d,-.4),null],100+i*16));
 assert.equal(s.count,2);
});
test('walking body fallback takes over earlier if fast motion blurs a hand',()=>{
 const s=state();tick(s,[p(-.25,0,-.4),null],100);
 const pose=d=>[p(-.25,d,-.4,{space:'pose'}),null];
 tick(s,pose(.7),212,'pose');assert.equal(s.sourcesUsed[0],'pose');assert.equal(s.pending,0);
 tick(s,pose(.78),245,'pose');assert.ok(s.pending>.15);
});
test('walking gait alternates foot lift while the torso remains level',async()=>{
 const {apeBodyPose,APE_EYE_HEIGHT}=await import('../ape-body-core.js');
 const a=apeBodyPose(APE_EYE_HEIGHT,0,0,true,0),b=apeBodyPose(APE_EYE_HEIGHT,0,Math.PI,true,0);
 assert.ok(a[32].y>a[31].y);assert.ok(b[31].y>b[32].y);
 assert.equal(a[23].y,b[23].y);assert.equal(a[24].y,b[24].y);
});
