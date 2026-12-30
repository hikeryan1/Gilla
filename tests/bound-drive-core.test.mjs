import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBoundDrive,stepBoundDrive,cancelBoundDrive,boundTuck,MAX_BOUND_LIFT,MAX_BOUND_SPEED} from '../bound-drive-core.js';
import {createMotionController,updateMotionController,consumeMotionJump,markVirtualJump} from '../motion-controller-core.js';
const p=(height,depth,x=.4)=>({height,depth,x,space:'body',calibrated:true});
const pair=(height,depth)=>[p(height,depth,-.4),p(height,depth,.4)];
function sim(){
 const b=createBoundDrive(),w=createMotionController();
 let y=0,vy=0,grounded=true,x=0,z=0,now=100,peak=0,launches=[];
 function feed(ps,opts={}){updateMotionController(w,'hand',ps,now,now,{gain:1.8,airborne:!grounded&&!b.active,...opts});}
 function step(heading=0,enabled=true){
  const a=stepBoundDrive(b,w,now,.016,{grounded,heading,enabled});
  if(a.lift){vy=a.lift;grounded=false;launches.push({at:now,lift:a.lift,heading:a.heading});}
  x-=Math.sin(a.heading)*a.distance;z-=Math.cos(a.heading)*a.distance;
  vy-=9.8*.016;y+=vy*.016;
  if(y<=0){y=0;vy=0;grounded=true;}else grounded=false;
  peak=Math.max(peak,y);now+=16;return a;
 }
 const advance=(n,heading=0,ps=null)=>{for(let i=0;i<n;i++){if(ps&&i%3===0)feed(ps);step(heading);}};
 return {b,w,feed,step,advance,get y(){return y},get x(){return x},get z(){return z},get now(){return now},get grounded(){return grounded},get peak(){return peak},launches};
}
test('one low palm push immediately generates a small physical virtual arc, then stops',()=>{
 const s=sim();s.feed([p(-.25,0,-.4),null]);s.advance(3);
 s.feed([p(-.34,.10,-.4),null]);const a=s.step();
 assert.ok(a.lift>=1.34&&a.lift<=MAX_BOUND_LIFT);assert.ok(s.y>0);assert.ok(s.z<0);
 s.advance(35,0,[p(-.34,.10,-.4),null]);
 assert.equal(s.launches.length,1);assert.equal(s.grounded,true);assert.ok(s.peak>.06&&s.peak<.24);
 assert.ok(s.z<-.3);const z=s.z;s.advance(40,0,[p(-.34,.10,-.4),null]);assert.equal(s.z,z);
 assert.equal(consumeMotionJump(s.w,s.now,true),0);
});
test('synchronous dual palm stroke creates one hop, not a pair of hops',()=>{
 const s=sim();s.feed(pair(-.25,0));s.advance(3);s.feed(pair(-.35,.1));s.step();
 assert.equal(s.w.count,2);s.advance(40,0,pair(-.35,.1));
 assert.equal(s.b.count,1);assert.equal(s.launches.length,1);assert.ok(s.z<-.6);
});
test('second hand within merge interval strengthens same hop',()=>{
 const s=sim();s.feed(pair(-.25,0));s.advance(3);s.feed([p(-.34,.08,-.4),p(-.25,0)]);s.step();
 s.advance(2);s.feed([p(-.38,.12,-.4),p(-.34,.10)]);s.step();
 assert.equal(s.w.count,2);s.advance(35,0,[p(-.38,.12,-.4),p(-.34,.10)]);
 assert.equal(s.b.count,1);
});
test('alternating distinct pushes chain successive bounds without a sliding tail',()=>{
 const s=sim();s.feed(pair(-.25,0));s.advance(3);s.feed([p(-.30,.065,-.4),p(-.25,0)]);s.step();
 s.advance(7);s.feed([p(-.34,.1,-.4),p(-.35,.12)]);s.step(Math.PI/2);
 assert.ok(s.b.queued);assert.ok(s.b.queued.reserve>0);
 s.advance(50,Math.PI/2,[p(-.34,.1,-.4),p(-.35,.12)]);
 assert.equal(s.launches.length,2);assert.ok(s.x<-.3);assert.ok(s.z<-.2);
 assert.ok(s.grounded);const x=s.x,z=s.z;s.advance(50,Math.PI/2,[p(-.34,.1,-.4),p(-.35,.12)]);assert.equal(s.x,x);assert.equal(s.z,z);
});
test('view rotation during flight does not bend its path',()=>{
 const s=sim();s.feed(pair(-.25,0));s.advance(3);s.feed(pair(-.38,.14));s.step(0);
 s.advance(20,Math.PI/2,pair(-.38,.14));assert.equal(s.x,0);assert.ok(s.z<-.3);
});
test('steady tracking and recovery cannot create new hop or horizontal drift',()=>{
 const s=sim();for(let i=0;i<16;i++){s.feed(pair(-.3,0));s.advance(3);}
 assert.equal(s.launches.length,0);assert.equal(s.z,0);
 for(let i=0;i<8;i++){s.feed(pair(-.3+i*.012,-i*.01));s.advance(3);}
 assert.equal(s.launches.length,0);
});
test('ordinary airborne bound still accepts low rows; explicit airborne jump suppresses them',()=>{
 const s=sim();s.feed(pair(-.25,0));s.advance(3);s.feed([p(-.35,.1,-.4),p(-.25,0)]);s.step();
 assert.ok(s.b.active&&!s.grounded);
 s.advance(7);s.feed([p(-.35,.1,-.4),p(-.37,.12)]);
 assert.equal(s.w.jump.phase,'idle');assert.equal(s.w.count,2);
 const w=createMotionController();markVirtualJump(w,100);updateMotionController(w,'hand',pair(-.3,.15),140,140,{airborne:true});
 assert.equal(w.pending,0);assert.equal(w.count,0);
});
test('tracking loss or jump preparation stops horizontal travel, without teleporting the flight down',()=>{
 const s=sim();s.feed(pair(-.25,0));s.advance(3);s.feed(pair(-.37,.12));s.step();
 const peakBefore=s.y,z=s.z;cancelBoundDrive(s.b,s.w);s.step();
 assert.ok(s.y>peakBefore);assert.equal(s.z,z);s.advance(35);assert.equal(s.grounded,true);
 assert.equal(s.b.queued,null);assert.equal(s.launches.length,1);
 const q=sim();q.feed(pair(-.25,0));q.advance(3);q.feed(pair(-.37,.12));q.step();q.advance(3);
 q.feed(pair(.4,0));const before=q.z;q.step();assert.equal(q.z,before);assert.equal(q.w.jump.phase,'arming');
});
test('a confirmed high jump queues separately, not as a bound',()=>{
 const s=sim();for(let i=0;i<8;i++){s.feed(pair(.42,0));s.advance(3);}
 assert.equal(s.w.jump.phase,'ready');s.feed(pair(.25,0));s.advance(3);s.feed(pair(-.03,0));s.step();
 assert.equal(s.launches.length,0);assert.equal(s.z,0);assert.ok(consumeMotionJump(s.w,s.now,true)>4);
});
test('speed and vertical lift stay bounded and no travel exceeds measured budget',()=>{
 const s=sim();s.feed(pair(-.2,0));s.advance(3);s.feed(pair(-.6,.55));const budget=s.w.pending;
 for(let i=0;i<30;i++){
  const a=s.step();assert.ok(a.distance<=MAX_BOUND_SPEED*.016+1e-8);assert.ok(a.lift<=MAX_BOUND_LIFT);
 }
 assert.ok(-s.z<=budget+1e-8);assert.ok(s.peak<.24);assert.ok(boundTuck(s.b)>=0);
});
