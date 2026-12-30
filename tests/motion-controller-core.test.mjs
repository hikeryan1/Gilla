import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMotionController,updateMotionController,consumeMotion,consumeMotionJump,contactMask,jumpLabel,markVirtualJump} from '../motion-controller-core.js';
import {createIndexSteer,updateIndexSteer,consumeIndexSteer} from '../index-steer-core.js';
import {updateStrokePlant} from '../ground-push-core.js';
const p=(h,d,x=.4,extra={})=>({height:h,depth:d,x,space:'body',calibrated:true,...extra});
const pair=(h,d=0)=>[p(h,d,-.4),p(h,d,.4)];
const tick=(s,ps,t,source='hand',opts={})=>updateMotionController(s,source,ps,t,t,{gain:1.8,...opts});
const drain=(s,start,n=600)=>{let d=0;for(let t=start;t<start+n;t+=16)d+=consumeMotion(s,t,.016);return d;};
test('single, repeated, alternating and simultaneous low palm strokes work',()=>{
 const s=createMotionController();
 tick(s,[p(-.25,0,-.4),p(-.25,0)],100);
 tick(s,[p(-.3,.05,-.4),p(-.25,0)],140);assert.equal(s.count,1);assert.ok(s.pending>.25);
 tick(s,[p(-.4,.10,-.4),p(-.25,.05)],180);assert.equal(s.count,2);
 tick(s,pair(-.4,.15),220);assert.equal(s.lastSide,'both');assert.ok(drain(s,220)>.7);
 assert.equal(consumeMotionJump(s,220,true),0);assert.equal(s.jump.phase,'idle');
 const t=createMotionController();
 [0,.05,.1,.15].forEach((d,i)=>tick(t,pair(-.3,d),100+i*40));assert.equal(t.count,2);assert.equal(t.lastSide,'both');
});
test('a quick low wrist stroke comes from body landmarks even when finger AI is lost',()=>{
 const s=createMotionController();
 [-.20,-.26,-.35,-.43].forEach((y,i)=>tick(s,[p(y,0,-.4,{space:'pose'}),null],100+i*52,'pose'));
 assert.equal(s.count,1);assert.ok(s.pending>.55);assert.equal(consumeMotionJump(s,260,true),0);
});
test('physical camera-scale jitter, claps and upward recovery earn no movement',()=>{
 const s=createMotionController();for(let i=0;i<50;i++)tick(s,pair(-.3+Math.sin(i)*.003,.002*Math.cos(i)),100+i*33);
 assert.equal(s.count,0);
 const a=createMotionController();for(let i=0;i<5;i++)tick(a,[p(-.3,0,-.4+i*.07),p(-.3,0,.4-i*.07)],100+i*40);assert.equal(a.count,0);
 const b=createMotionController();[-.50,-.44,-.35,-.24].forEach((y,i)=>tick(b,pair(y,0),100+i*40));assert.equal(b.pending,0);
});
test('dual streams cannot double count a hand stroke or override a low hand to arm jumping',()=>{
 const s=createMotionController(),single=createMotionController();
 for(let i=0;i<7;i++){
  const t=100+i*48,ps=pair(-.3,i*.035);
  tick(single,ps,t);tick(s,ps,t);
  tick(s,pair(.40,1+i*.09),t+10,'pose');
 }
 assert.equal(s.count,single.count);assert.ok(Math.abs(s.pending-single.pending)<1e-8);assert.equal(s.jump.phase,'idle');
 assert.equal(consumeMotionJump(s,420,true),0);
});
test('a source switch does not teleport; pose can then independently drive a stroke',()=>{
 const s=createMotionController();tick(s,[p(-.3,0,-.4),null],100);
 tick(s,[p(-.4,1,-.4,{space:'pose'}),null],310,'pose');assert.equal(s.pending,0);
 tick(s,[p(-.46,1.08,-.4,{space:'pose'}),null],355,'pose');assert.ok(s.pending>.2);
});
test('both high wrists pause, then a real simultaneous downward gesture exclusively jumps',()=>{
 const s=createMotionController();
 for(let t=100;t<=380;t+=40)tick(s,pair(.40),t);
 assert.match(jumpLabel(s,380),/Ready/);
 tick(s,pair(.28),420);assert.equal(s.pending,0);
 tick(s,pair(.03),460);assert.equal(s.pending,0);
 assert.ok(consumeMotionJump(s,460,true)>4);
 assert.equal(consumeMotionJump(s,461,true),0);
 for(let t=480;t<850;t+=40){tick(s,pair(-.3,.12),t,'hand',{airborne:true});assert.equal(s.pending,0);}
 assert.equal(s.count,0);
});
test('passing rapidly through high posture cannot jump or drive on the downward remainder',()=>{
 const s=createMotionController();tick(s,pair(.38),100);tick(s,pair(.22),145);tick(s,pair(-.15),185);tick(s,pair(-.45),225);
 assert.equal(consumeMotionJump(s,230,true),0);assert.equal(s.pending,0);
});
test('one lower wrist or two high wrists moving backward cannot jump',()=>{
 const s=createMotionController();for(let t=100;t<=380;t+=40)tick(s,pair(.40),t);
 tick(s,[p(.0,0,-.4),p(.40,.2)],420);assert.equal(consumeMotionJump(s,420,true),0);
 const b=createMotionController();for(let t=100;t<=380;t+=40)tick(b,pair(.40),t);
 for(let t=420;t<610;t+=40)tick(b,pair(.38,(t-400)*.001),t);
 assert.equal(consumeMotionJump(b,610,true),0);
});
test('without reliable shoulder calibration jump cannot start',()=>{
 const s=createMotionController();for(let t=100;t<=400;t+=40)tick(s,pair(.4).map(x=>({...x,calibrated:false})),t);
 tick(s,pair(.0),440);assert.equal(consumeMotionJump(s,440,true),0);
});
test('momentum glides over render frames, is bounded by earned distance, expires on lost tracking',()=>{
 const s=createMotionController();tick(s,pair(-.3),100);tick(s,pair(-.4,.10),140);
 const budget=s.pending;assert.ok(budget>1);
 let moved=0,vel=[];
 for(let t=140;t<460;t+=16){
  tick(s,pair(-.4,.10),t+1);
  const d=consumeMotion(s,t+1,.016);vel.push(d);moved+=d;
 }
 assert.ok(vel[0]>0&&vel[1]>vel[0]);assert.ok(vel.slice(2,8).every(x=>x>0));
 assert.ok(moved<=budget+1e-6);assert.equal(consumeMotion(s,1200,.016),0);
});
test('jump windup cancels residual horizontal momentum instead of using it as a launch',()=>{
 const s=createMotionController();tick(s,pair(-.3),100);tick(s,pair(-.4,.1),140);assert.ok(s.pending>0);
 tick(s,pair(.4),180);assert.equal(s.pending,0);assert.equal(consumeMotion(s,180,.016),0);
});
test('a steering hand is excluded but the other still drives; index stays latched when second hand points',()=>{
 const s=createMotionController(),j=createIndexSteer(),pt=x=>({x,y:.4,scale:.3,pointing:true});
 updateIndexSteer(j,[pt(.4),null],100);updateIndexSteer(j,[pt(.43),null],135);
 assert.equal(j.owner,0);tick(s,pair(-.3),140,'hand',{steer:0});
 tick(s,pair(-.4,.08),180,'hand',{steer:0});assert.equal(s.count,1);assert.equal(s.lastSide,1);
 updateIndexSteer(j,[pt(.48),pt(.8)],180);assert.equal(j.owner,0);assert.ok(consumeIndexSteer(j,180,.016).yaw>.05);
});
test('index dropout reanchors without sudden spin; subsequent swipe works',()=>{
 const j=createIndexSteer(),pt=x=>({x,y:.4,scale:.3,pointing:true});
 updateIndexSteer(j,[pt(.4),null],100);updateIndexSteer(j,[pt(.42),null],140);
 updateIndexSteer(j,[null,null],180);assert.equal(j.owner,0);assert.equal(consumeIndexSteer(j,180,.016).yaw,0);
 updateIndexSteer(j,[pt(.8),null],220);assert.equal(consumeIndexSteer(j,220,.016).yaw,0);
 updateIndexSteer(j,[pt(.84),null],260);assert.ok(consumeIndexSteer(j,260,.016).yaw>0);
});
test('each floor stroke plants once; release when shoulder exceeds reach without sliding the anchor',()=>{
 const st={id:null,anchor:null},a={x:0,y:.85,z:0},b={x:0,y:0,z:-.6},reach=1.12;
 const first=updateStrokePlant(st,1,a,b,0,true,reach);assert.ok(first);
 const second=updateStrokePlant(st,1,{...a,z:-.4},{...b,z:-1},0,true,reach);assert.deepEqual(second,first);
 assert.equal(updateStrokePlant(st,1,{...a,z:-2},{...b,z:-2.6},0,true,reach),null);
 assert.equal(updateStrokePlant(st,1,{...a,z:-2},{...b,z:-2.6},0,true,reach),null);
 assert.ok(updateStrokePlant(st,2,{...a,z:-2},{...b,z:-2.6},0,true,reach));
 assert.equal(updateStrokePlant(st,2,a,b,0,false,reach),null);
 assert.equal(updateStrokePlant(st,2,a,b,0,true,reach),null);
});
