import test from 'node:test';
import assert from 'node:assert/strict';
import {createSweepGesture,resetSweepGesture,updateSweepGesture,sweepSpeed,sweepArmed,raisedSweepPair,handSweepSample,poseSweepSample} from '../sweep-core.js';
const pair=(width=.66,y=.24,depth=-.5,space='torso',elbowWidth=.68,elbowY=-.10)=>[
 {x:-width/2,y,depth,wrist:true,space,elbow:{x:-elbowWidth/2,y:elbowY}},
 {x: width/2,y,depth,wrist:true,space,elbow:{x: elbowWidth/2,y:elbowY}}
];
const update=(s,t,p,source='pose',received=t)=>updateSweepGesture(s,source,p,t,received);
const elbows=(w=.94,y=-.28)=>pair(.66,0,-.4,'torso',w,y).map(p=>({wrist:false,space:'torso',elbow:p.elbow}));
test('demonstrated lift, hold, fast outward/down/back sweep walks on the first moving observation',()=>{
 const s=createSweepGesture();
 update(s,100,[null,null]);update(s,300,pair(.58,.05));
 update(s,370,pair(.66,.25));update(s,600,pair(.68,.26));
 assert.ok(sweepArmed(s,601));
 assert.equal(update(s,700,pair(.99,.12,-.31)),true);
 assert.equal(s.count,1);assert.ok(sweepSpeed(s,701)>=4.5);
 update(s,780,[null,null]);assert.ok(sweepSpeed(s,790)>0);
 update(s,1600,[null,null]);assert.equal(sweepSpeed(s,1601),0);
});
test('short stroke at low inference rate works without visible low starting hands',()=>{
 const s=createSweepGesture();
 update(s,100,[null,null]);assert.equal(update(s,300,pair(.67,.23)),false);
 assert.equal(update(s,470,pair(1.10,.05,-.30)),true);assert.equal(s.count,1);
});
test('body elbows complete a fast sweep even when both wrists vanish after a raised anchor',()=>{
 const s=createSweepGesture();
 update(s,100,pair(.68,.26));update(s,160,pair(.69,.27));
 assert.equal(update(s,265,elbows(1.0,-.30)),true);
 assert.ok(sweepSpeed(s,266)>4.4);
});
test('hand model can arm and pose model can complete using independent elbow observations',()=>{
 const s=createSweepGesture();
 update(s,100,pair(.65,.23),'hands');
 update(s,165,pair(.66,.24),'hands');
 assert.equal(update(s,260,elbows(.98,-.31),'pose'),true);
 assert.equal(s.count,1);
});
test('partial observations of opposite moving hands in nearby packets combine once',()=>{
 const s=createSweepGesture();
 update(s,100,pair(.66,.26),'hands');update(s,160,pair(.66,.26),'hands');
 const p=pair(1.02,.09,-.30);
 assert.equal(update(s,240,[p[0],null],'pose'),false);
 assert.equal(update(s,305,[null,p[1]],'hands'),true);assert.equal(s.count,1);
});
test('partial arm observations too far apart cannot combine',()=>{
 const s=createSweepGesture();update(s,100,pair(.66,.26));update(s,160,pair(.66,.26));
 const p=pair(1.02,.09,-.30);
 assert.equal(update(s,220,[p[0],null]),false);
 assert.equal(update(s,400,[null,p[1]]),false);assert.equal(s.count,0);
});
test('hand disappearance alone, including a raised pair dropping out, cannot walk',()=>{
 const s=createSweepGesture();update(s,100,pair(.66,.26));update(s,160,pair(.66,.26));
 for(const t of [240,300,390,500])assert.equal(update(s,t,[null,null]),false);
 assert.equal(s.count,0);
});
test('one hand, stationary hands, horizontal-only swipe, and simple lowering are not walking',()=>{
 for(const p of [
  [pair(1.0,.03)[0],pair(.66,.25)[1]],
  pair(.66,.25),pair(1.05,.25),pair(.66,-.2),
  pair(.66,.25,-.25),pair(.08,.24)
 ]){
  const s=createSweepGesture();update(s,100,pair(.66,.25));update(s,160,pair(.66,.25));
  assert.equal(update(s,250,p),false);assert.equal(s.count,0);
 }
});
test('hands move together sideways or clap-like inward, neither produces walking',()=>{
 const s=createSweepGesture();update(s,100,pair(.65,.25));update(s,160,pair(.65,.25));
 const p=pair(.65,.08).map(v=>({...v,x:v.x+.22}));
 assert.equal(update(s,230,p),false);
 assert.equal(update(s,300,pair(.10,.10)),false);assert.equal(s.count,0);
});
test('two asynchronous trackers cannot double trigger a single sweep; later new lifts can repeat',()=>{
 const s=createSweepGesture();
 update(s,100,pair(.66,.25),'pose');update(s,125,pair(.66,.25),'hands');
 update(s,160,pair(.68,.26),'pose');
 assert.equal(update(s,245,pair(1.0,.10,-.3),'hands',270),true);
 assert.equal(update(s,250,pair(1.0,.09,-.3),'pose',300),false);
 assert.equal(s.count,1);
 update(s,520,pair(.66,.25),'pose');update(s,580,pair(.69,.27),'hands');
 assert.equal(update(s,670,pair(1.05,.06,-.3),'pose'),true);assert.equal(s.count,2);
});
test('held objects, cancelled state, stalled tracking and stale packets cannot move',()=>{
 const s=createSweepGesture();update(s,100,pair(.66,.25));update(s,160,pair(.66,.25));
 const p=pair(1.05,.05);p[0].held=true;
 assert.equal(update(s,240,p),false);assert.equal(sweepSpeed(s,241),0);
 update(s,400,pair(.66,.25));assert.equal(update(s,500,pair(1.0,.05),'pose',1000),false);
 resetSweepGesture(s);update(s,1100,pair(.66,.25));assert.equal(update(s,1200,pair(1.0,.05)),true);
 assert.equal(sweepSpeed(s,1650),0);
});
test('camera-only fallback needs observed lift and synchronized sweep, not mere retraction',()=>{
 const s=createSweepGesture(),q=(w,y)=>pair(w,y,-.3,'camera').map(p=>({...p,elbow:null}));
 assert.equal(update(s,100,q(.58,-.45),'hands'),false);
 assert.equal(update(s,180,q(.66,-.20),'hands'),false);
 assert.ok(sweepArmed(s,181));assert.equal(update(s,280,q(.99,-.36),'hands'),true);
});
test('arm coordinates are shoulder-relative and missing wrists retain actual elbow observations',()=>{
 const frame={span:.40,aspect:1.33,metricWidth:.38,center:{x:.5,y:.72}};
 const w={x:.66,y:.57,z:-.2},e={x:.66,y:.82,z:-.05},sh={x:.60,y:.72,z:0};
 const hand=handSweepSample(w,.09,frame,1.33,e);
 assert.ok(hand.y>.2&&hand.elbow.y<0&&hand.wrist);
 assert.ok(raisedSweepPair([hand,{...hand,x:-hand.x}]));
 const pose=poseSweepSample(frame,null,sh,e,null,null,null);
 assert.ok(pose.elbow.y<0);assert.equal(pose.wrist,false);
});
