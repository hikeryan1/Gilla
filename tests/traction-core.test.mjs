import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTraction,resetTraction,stopTraction,releaseTraction,tractionSample,updateTraction,consumeTraction,tractionMask} from '../traction-core.js';
import {updateStrokePlant} from '../ground-push-core.js';
const p=(z,x=.3,height=-.25,y=-.4,extra={})=>({x,y,z,height,space:'spatial',quality:'fused',...extra});
const pair=z=>[p(z,-.3),p(z,.3)];
const tick=(s,ps,t,source='hand',extra={})=>updateTraction(s,source,ps,t,t,extra);
test('a measured backward palm starts moving immediately, without a completed gesture',()=>{
 for(const mask of [[true,false],[false,true],[true,true]]){
  const s=createTraction();tick(s,pair(-.7).map((v,i)=>mask[i]?v:null),100);
  tick(s,pair(-.65).map((v,i)=>mask[i]?v:null),140);
  const motion=consumeTraction(s,140,1/60);
  assert.ok(motion.z<-.01);assert.equal(tractionMask(s,140),(mask[0]?1:0)|(mask[1]?2:0));
  assert.equal(s.count,mask.filter(Boolean).length);
 }
});
test('two simultaneous hands reinforce velocity without doubling max speed',()=>{
 const run=(both)=>{const s=createTraction();tick(s,[p(-.8,-.3),both?p(-.8):null],100);tick(s,[p(-.76,-.3),both?p(-.76):null],140);return -consumeTraction(s,140,.016,1).z;};
 const a=run(false),b=run(true);assert.ok(b>a*1.2&&b<a*1.7);
});
test('releasing, returning forward or lifting brakes instead of spending queued travel',()=>{
 for(const next of [p(-.8),p(-.55,.3,.30),p(-.62,.3,-.25,-.20),p(-.62,.3,-.25,-.4,{blocked:true})]){
  const s=createTraction();tick(s,[p(-.80),null],100);tick(s,[p(-.62),null],140);
  consumeTraction(s,140,.016);assert.ok(s.speed>1);
  tick(s,[next,null],175);assert.equal(tractionMask(s,175),0);
  for(let t=175;t<325;t+=16)consumeTraction(s,t,.016);
  assert.ok(s.speed<.02);assert.deepEqual(consumeTraction(s,340,.016),{x:0,z:0});
 }
});
test('stationary jitter, clapping, raised hands, and downward-only gestures do not walk',()=>{
 const s=createTraction();
 for(let i=0;i<100;i++){const t=100+i*33;tick(s,pair(-.5+.002*Math.cos(i)),t);assert.equal(consumeTraction(s,t,.016).z,0);}
 const clap=createTraction();for(let i=0;i<6;i++)tick(clap,[p(-.5,-.4+i*.07),p(-.5,.4-i*.07)],100+i*40);assert.equal(tractionMask(clap,300),0);
 const down=createTraction();
 for(let i=0;i<8;i++){const t=100+i*40;tick(down,[p(-.5,.3,.40-i*.14,.2-i*.07),null],t);assert.equal(consumeTraction(down,t,.016).z,0);}
});
test('stale or missing observations stop traction and never cause endless gliding',()=>{
 const s=createTraction();tick(s,[p(-.8),null],100);tick(s,[p(-.65),null],140);consumeTraction(s,140,.016);
 assert.ok(s.speed>1);
 let distance=0;for(let t=156;t<400;t+=16)distance-=consumeTraction(s,t,.016).z;
 assert.ok(distance<.75);assert.equal(tractionMask(s,400),0);assert.equal(s.speed,0);
 assert.deepEqual(consumeTraction(s,1000,.016),{x:0,z:0});
});
test('alternating strokes bridge camera frames and replant each side independently',()=>{
 const s=createTraction();let distance=0,active=0;
 for(let i=0;i<130;i++){
  const t=100+i*16,f=(i%20)/20,g=((i+10)%20)/20,triangle=f=>f<.5?f*.55:(1-f)*.55;
  if(i%2===0)tick(s,[p(-.85+triangle(f),-.3),p(-.85+triangle(g),.3)],t);
  const travel=consumeTraction(s,t,.016);distance-=travel.z;if(travel.z<-.001)active++;
  assert.ok(Math.hypot(travel.x,travel.z)<=6.2*.016+1e-8);
 }
 assert.ok(s.count>=10);assert.ok(distance>3);assert.ok(active>105);
});
test('longer/faster back motion changes live walking speed proportionally',()=>{
 const get=(d,dt)=>{const s=createTraction();tick(s,[p(-.8),null],100);tick(s,[p(-.8+d),null],100+dt);return -consumeTraction(s,100+dt,.016,1).z;};
 assert.ok(get(.09,50)>get(.025,50)*2);
 assert.ok(get(.05,25)>get(.05,100)*2);
});
test('body wrist stream supplies motion after detailed hand loss without coordinate teleport',()=>{
 const s=createTraction();
 tick(s,[p(-.8),null],100);tick(s,[p(-.77),null],140);
 tick(s,[p(-.2,.3,-.25,-.4,{space:'pose'}),null],150,'pose');
 tick(s,[null,null],175);
 assert.equal(tractionMask(s,175),0);
 tick(s,[p(-.16,.3,-.25,-.4,{space:'pose'}),null],190,'pose');
 assert.ok(consumeTraction(s,190,.016).z<0);assert.equal(tractionMask(s,190),1);
});
test('gripping and steering exclude only the relevant hand',()=>{
 const s=createTraction();tick(s,pair(-.8),100,'hand',{steer:0});tick(s,pair(-.74),140,'hand',{steer:0});
 assert.equal(tractionMask(s,140),2);
 tick(s,pair(-.7),170,'hand',{blocked:[false,true],steer:0});assert.equal(tractionMask(s,170),0);
});
test('contact identifier keeps a single reachable floor anchor, releasing at reach limit',()=>{
 const s=createTraction(),anchor={id:null,anchor:null},shoulder={x:0,y:.87,z:0},goal={x:.1,y:0,z:-.46};
 tick(s,[p(-.8),null],100);tick(s,[p(-.74),null],140);const id=s.hands[0].contact;
 const point=updateStrokePlant(anchor,id,shoulder,goal,0,true,1.12);assert.ok(point);
 tick(s,[p(-.68),null],180);assert.equal(s.hands[0].contact,id);
 const next=updateStrokePlant(anchor,id,{...shoulder,z:-.1},{...goal,z:-.9},0,true,1.12);assert.deepEqual(next,point);
 assert.equal(updateStrokePlant(anchor,id,{...shoulder,z:-2},goal,0,true,1.12),null);
 releaseTraction(s,0);assert.equal(tractionMask(s,180),0);
 tick(s,[p(-.62),null],220);assert.ok(s.hands[0].contact>id);
});
test('bounded render substeps make motion similar at different display rates',()=>{
 function run(hz){
  const s=createTraction();let sum=0;const dt=1/hz;let next=100,idx=0;
  for(let t=100;t<500;t+=dt*1000){
   while(next<=t+.1&&next<=350){tick(s,[p(-.83+idx*.035),null],next);next+=35;idx++;}
   sum-=consumeTraction(s,t,dt,1.5).z;
  }
  return sum;
 }
 const a=run(60),b=run(120),c=run(30);
 assert.ok(a>.3&&Math.abs(a-b)<.12&&Math.abs(a-c)<.24,[a,b,c]);
});
test('reset and stop discard all velocity; sample uses raw spatial wrist when present',()=>{
 const s=createTraction(),r=tractionSample({x:1,height:-.2,depth:5,space:'body',calibrated:true},{delta:{x:.3,y:-.5,z:-.6},quality:'fused'});
 assert.deepEqual([r.x,r.y,r.z,r.space],[.3,-.5,-.6,'spatial']);
 tick(s,[r,null],100);tick(s,[{...r,z:-.5},null],140);consumeTraction(s,140,.016);stopTraction(s);assert.equal(s.speed,0);
 resetTraction(s);assert.deepEqual(consumeTraction(s,160,.016),{x:0,z:0});
});
test('adaptive filter rejects alternating depth jitter while responding immediately to deliberate fast motion',()=>{
 const s=createTraction();
 for(let i=0;i<75;i++){const t=100+i*17;tick(s,[p(-.5+(i%2?.010:-.010)),null],t);assert.ok(Math.abs(consumeTraction(s,t,.017).z)<.001);}
 const q=createTraction();tick(q,[p(-.75),null],100);tick(q,[p(-.70),null],127);
 assert.ok(consumeTraction(q,127,.016).z<-.008);
});
