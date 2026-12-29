import test from 'node:test';
import assert from 'node:assert/strict';
import {createPushGesture,updatePushGesture,pushSpeed,cancelPushGesture,handPushSample,posePushSample,posePushAvailable} from '../push-core.js';
const pair=(depth,width=.62,y=0)=>[{x:-width/2,y,depth},{x:width/2,y,depth}];
const feed=(s,t,p,source='pose',received=t)=>updatePushGesture(s,source,p,t,received);
function arm(s,t=100,source='pose'){
 feed(s,t,pair(-.42),source);feed(s,t+60,pair(-.53),source);
 assert.equal(feed(s,t+120,pair(-.67),source),false);
 assert.equal(s.stage,'armed');
}
function stroke(s,t=100,source='pose'){arm(s,t,source);assert.equal(feed(s,t+185,pair(-.48),source),false);return feed(s,t+235,pair(-.41),source);}
test('direct reach then backward push walks once without vertical or outward preparation',()=>{
 const s=createPushGesture();assert.equal(stroke(s),true);
 assert.ok(pushSpeed(s,340)>4);
 assert.equal(feed(s,400,pair(-.32)),false);
 assert.equal(s.count,1);
 feed(s,500,pair(-.32));assert.ok(pushSpeed(s,550)>3);
});
test('unarmed backwards movement or an initially extended pose never walks',()=>{
 const s=createPushGesture();
 for(const [t,d] of [[100,-.8],[160,-.74],[220,-.60],[300,-.40],[380,-.33]])assert.equal(feed(s,t,pair(d)),false);
 assert.equal(s.count,0);assert.equal(pushSpeed(s,380),0);
});
test('each repeat must reach forward again; staying back never repeats',()=>{
 const s=createPushGesture();assert.equal(stroke(s),true);
 for(let t=400;t<700;t+=60)assert.equal(feed(s,t,pair(-.41)),false);
 feed(s,700,pair(-.53));feed(s,770,pair(-.70));assert.equal(s.stage,'armed');
 assert.equal(feed(s,830,pair(-.49)),false);assert.equal(feed(s,890,pair(-.42)),true);
 assert.equal(s.count,2);
});
test('hands can move slightly out of sync and still recognize a compact deliberate stroke',()=>{
 const s=createPushGesture();arm(s);
 const p=pair(-.48,.54,.04);p[0].depth=-.55;
 assert.equal(feed(s,285,p),false);
 const q=pair(-.46,.56,.02);q[0].depth=-.51;
 assert.equal(feed(s,345,q),true);
});
test('random small depth jitter cannot arm a stroke',()=>{
 const s=createPushGesture();
 const depths=[-.44,-.50,-.42,-.49,-.46,-.40,-.51,-.47,-.43,-.50,-.41,-.49];
 depths.forEach((d,i)=>assert.equal(feed(s,100+i*55,pair(d)),false));
 assert.equal(s.count,0);
});
test('a one-frame forward tracking spike that immediately returns does not arm or walk',()=>{
 const s=createPushGesture();
 for(const [t,d] of [[100,-.4],[160,-.4],[220,-.75],[280,-.4],[340,-.4],[400,-.4]])assert.equal(feed(s,t,pair(d)),false);
 assert.equal(s.count,0);assert.equal(s.stage,'reach');
});
test('a one-frame backward spike after a genuine reach does not walk',()=>{
 const s=createPushGesture();arm(s);
 assert.equal(feed(s,280,pair(-.35)),false);
 assert.equal(feed(s,330,pair(-.66)),false);
 assert.equal(feed(s,380,pair(-.67)),false);
 assert.equal(s.count,0);
});
test('one hand, pure forward reach, sideways motion, clap and vertical sweep do not walk',()=>{
 for(const scenario of [
  [{...pair(-.35)[0]},pair(-.67)[1]],pair(-.95),pair(-.67,.95),
  pair(-.35,.10),pair(-.35,.62,-.80),[pair(-.35)[1],pair(-.35)[0]],
  [null,pair(-.35)[1]]
 ]){
  const s=createPushGesture();arm(s);assert.equal(feed(s,285,scenario),false);
  assert.equal(feed(s,345,scenario),false);assert.equal(s.count,0);
 }
});
test('circle and held object cancel already armed or active locomotion',()=>{
 for(const flag of ['held','circle']){
  const s=createPushGesture();assert.equal(stroke(s),true);
  const p=pair(-.45);p[0][flag]=true;
  assert.equal(feed(s,400,p),false);assert.equal(pushSpeed(s,401),0);
 }
});
test('stale or missing pairs cannot initiate a stroke; lost tracking stops motion promptly',()=>{
 const s=createPushGesture();arm(s);
 assert.equal(feed(s,280,pair(-.42),'pose',900),false);assert.equal(s.stage,'reach');
 assert.equal(stroke(s,1000),true);assert.ok(pushSpeed(s,1236)>0);
 feed(s,1330,[null,null]);assert.equal(pushSpeed(s,1500),0);
 cancelPushGesture(s);assert.equal(pushSpeed(s,1501),0);
});
test('palm-size fallback recognizes a genuine forward and back cycle',()=>{
 const s=createPushGesture(),f={span:.40,center:{x:.5,y:.5}};
 const hands=(size,projection=.95)=>[.66,.34].map(x=>handPushSample({x,y:.54},size,f,1.33,{projection}));
 for(const [t,size] of [[100,.070],[160,.079],[220,.089]])assert.equal(feed(s,t,hands(size),'hands-torso'),false);
 assert.equal(s.stage,'armed');assert.equal(feed(s,285,hands(.073),'hands-torso'),false);assert.equal(feed(s,345,hands(.070),'hands-torso'),true);
});
test('palm rotation cannot arm or complete a palm-scale-only stroke',()=>{
 const s=createPushGesture(),f={span:.4,center:{x:.5,y:.5}};
 const hands=(size,projection)=>[.66,.34].map(x=>handPushSample({x,y:.54},size,f,1.33,{projection}));
 for(const [t,size,proj] of [[100,.070,.65],[160,.079,.81],[220,.089,.98],[285,.073,.65],[345,.070,.65]])assert.equal(feed(s,t,hands(size,proj),'hands-torso'),false);
 assert.equal(s.count,0);
});
test('torso scaling removes camera-distance change in hand fallback',()=>{
 const s=createPushGesture();
 const hands=(size,span)=>[.66,.34].map(x=>handPushSample({x,y:.54},size,{span,center:{x:.5,y:.5}},1.33));
 for(const [t,size,span] of [[100,.085,.40],[170,.10,.470588],[220,.068,.32],[300,.085,.40]])assert.equal(feed(s,t,hands(size,span),'hands-torso'),false);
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
test('tracking source changes and reacquisition cannot reuse unrelated depth baselines',()=>{
 const s=createPushGesture();arm(s);
 assert.equal(feed(s,280,pair(1.5),'hands-camera'),false);assert.equal(s.stage,'reach');
 assert.equal(feed(s,340,pair(1.8),'hands-camera'),false);assert.equal(s.count,0);
});
test('body tracking gets priority while fresh; fallback becomes eligible after loss',()=>{
 assert.equal(posePushAvailable(-Infinity,100),false);
 assert.equal(posePushAvailable(100,499),true);
 assert.equal(posePushAvailable(100,500),false);
});
test('lower-rate but reliable inference can still complete a deliberate cycle',()=>{
 const s=createPushGesture();
 feed(s,100,pair(-.42));feed(s,240,pair(-.54));feed(s,380,pair(-.68));
 assert.equal(s.stage,'armed');feed(s,510,pair(-.48));assert.equal(feed(s,650,pair(-.42)),true);
});
