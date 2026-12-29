import test from 'node:test';
import assert from 'node:assert/strict';
import {createPushGesture,updatePushGesture,pushSpeed,cancelPushGesture,handPushSample,posePushSample} from '../push-core.js';
const pair=(depth,width=.62,y=0)=>[{x:-width/2,y,depth},{x:width/2,y,depth}];
const feed=(s,t,p,source='pose',received=t)=>updatePushGesture(s,source,p,t,received);
test('direct backward push recognizes quickly without vertical or outward preparation',()=>{
 const s=createPushGesture();
 assert.equal(feed(s,100,pair(-.8)),false);
 assert.equal(feed(s,150,pair(-.74)),false);
 assert.equal(feed(s,200,pair(-.66)),true);
 assert.ok(pushSpeed(s,205)>4);
 assert.equal(feed(s,350,pair(-.40)),false);
 assert.equal(s.count,1);
 feed(s,500,pair(-.40));
 assert.ok(pushSpeed(s,550)>3);
});
test('reach forward only rearms, then next backward push triggers again',()=>{
 const s=createPushGesture();
 feed(s,100,pair(-.8));feed(s,200,pair(-.58));feed(s,300,pair(-.42));
 assert.equal(feed(s,400,pair(-.67)),false);
 assert.equal(feed(s,500,pair(-.82)),false);
 assert.equal(feed(s,600,pair(-.64)),true);
 assert.equal(s.count,2);
});
test('hands need not have identical movement or timing; a compact stroke works',()=>{
 const s=createPushGesture();
 feed(s,100,pair(-.8));
 const p=pair(-.67,.54,.04);p[0].depth=-.72;
 assert.equal(feed(s,170,p),false);
 p[1].depth=-.62;p[0].depth=-.67;
 assert.equal(feed(s,210,p),true);
});
test('one hand, pure forward reach, sideways motion, clap and vertical sweep do not walk',()=>{
 for(const scenario of [
  [{...pair(-.55)[0]},pair(-.8)[1]],
  pair(-1),pair(-.8,.95),pair(-.55,.10),pair(-.8,.62,-.65),
  [pair(-.55)[1],pair(-.55)[0]],
  [null,pair(-.55)[1]]
 ]){
  const s=createPushGesture();feed(s,100,pair(-.8));assert.equal(feed(s,230,scenario),false);assert.equal(s.count,0);
 }
});
test('fist can push if it is not holding anything; circle and held object cannot',()=>{
 for(const flag of ['held','circle']){
  const s=createPushGesture();
  feed(s,100,pair(-.8));const p=pair(-.55);p[0][flag]=true;
  assert.equal(feed(s,200,p),false);assert.equal(pushSpeed(s,201),0);
 }
});
test('a late or missing pair cannot trigger movement; lost tracking stops the pulse',()=>{
 const s=createPushGesture();
 feed(s,100,pair(-.8));assert.equal(feed(s,250,pair(-.55),'pose',900),false);
 feed(s,1000,pair(-.8));feed(s,1100,pair(-.60));
 assert.ok(pushSpeed(s,1101)>0);
 feed(s,1200,[null,null]);assert.equal(pushSpeed(s,1500),0);
 cancelPushGesture(s);assert.equal(pushSpeed(s,1501),0);
});
test('palm-size fallback recognizes depth from both palms shrinking without lateral sweep',()=>{
 const s=createPushGesture(),f={span:.40,center:{x:.5,y:.5}};
 const hands=(size,span=.40)=>[.66,.34].map(x=>handPushSample({x,y:.54},size,{...f,span},1.33));
 feed(s,100,hands(.085),'hands-torso');
 assert.equal(feed(s,180,hands(.070),'hands-torso'),true);
 assert.ok(pushSpeed(s,181)>4);
});
test('torso scaling removes camera-distance change in hand fallback',()=>{
 const s=createPushGesture();
 const hands=(size,span)=>[.66,.34].map(x=>handPushSample({x,y:.54},size,{span,center:{x:.5,y:.5}},1.33));
 feed(s,100,hands(.085,.40),'hands-torso');
 assert.equal(feed(s,200,hands(.068,.32),'hands-torso'),false);
});
test('body depth is relative to shoulder, with positive retraction',()=>{
 const f={span:.35,aspect:1.33,metricWidth:.38,center:{x:.5,y:.45}};
 const sh={x:.62,y:.45,z:0},wr={x:.65,y:.6,z:-.20},sw={x:.19,y:0,z:0},ww={x:.20,y:.15,z:-.50};
 const a=posePushSample(f,wr,sh,null,ww,sw,null);
 const b=posePushSample(f,{...wr,z:-.11},sh,null,{...ww,z:-.35},sw,null);
 assert.ok(b.depth-a.depth>.15);
 const c=posePushSample(f,{...wr,z:wr.z+.30},{...sh,z:.30},null,{...ww,z:ww.z+.30},{...sw,z:.30},null);
 assert.ok(Math.abs(c.depth-a.depth)<1e-8);
});
test('tracking source changes cannot use unrelated depth baselines',()=>{
 const s=createPushGesture();feed(s,100,pair(-.8));assert.equal(feed(s,200,pair(1.5),'hands-camera'),false);
});
