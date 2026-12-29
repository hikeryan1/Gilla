import test from 'node:test';
import assert from 'node:assert/strict';
import {circlePose,createCircleDrag,cancelCircleDrag,updateCircleDrag,consumeCircleDrag} from '../drag-core.js';

function hand(kind='circle',scale=1,offset=.3){
 const p=[[0,0],[-.03,-.015],[-.05,-.04],[-.06,-.07],[-.035,-.10],
 [-.04,-.09],[-.04,-.135],[-.04,-.13],[-.033,-.1],
 [0,-.10],[0,-.15],[0,-.19],[0,-.23],
 [.04,-.09],[.04,-.14],[.04,-.18],[.04,-.21],
 [.07,-.08],[.07,-.12],[.07,-.16],[.07,-.18]];
 if(kind==='open')p[8]=[-.04,-.24];
 if(kind==='fist')for(const [i,x] of [[12,0],[16,.04],[20,.07]])p[i]=[x,-.09];
 return p.map(([x,y])=>({x:offset+x*scale,y:offset+y*scale,z:0}));
}
const obs=(x,y=0,circle=true,space='torso')=>({x,y,circle,space});
function begin(s,i=0,t=100){
 const pair=[null,null];pair[i]=obs(0);assert.equal(updateCircleDrag(s,pair,t,t),false);
 assert.equal(updateCircleDrag(s,pair,t+30,t+30),true);
 assert.equal(s.owner,i);assert.deepEqual(consumeCircleDrag(s,t+30,.016),{yaw:0,pitch:0});
}
test('thumb-index circle accepted at two distances; open palm and fist rejected',()=>{
 assert.equal(circlePose(hand(),1),true);
 assert.equal(circlePose(hand('circle',.25),1),true);
 assert.equal(circlePose(hand('open'),1),false);
 assert.equal(circlePose(hand('fist'),1),false);
});
test('either free hand can clutch while two circles or an occupied hand cannot start drag',()=>{
 const s=createCircleDrag();
 updateCircleDrag(s,[obs(0),obs(0)],100);updateCircleDrag(s,[obs(0),obs(0)],140);
 assert.equal(s.owner,null);
 updateCircleDrag(s,[{...obs(0),held:true},null],180);assert.equal(s.candidate,null);
 begin(s,1,200);
});
test('drag left/right and up/down produce relative view deltas; stationary does not continue turning',()=>{
 const s=createCircleDrag();begin(s);
 updateCircleDrag(s,[obs(.15,-.10),null],160,160);let d=consumeCircleDrag(s,160,.016);
 assert.ok(d.yaw>0&&d.pitch>0);
 for(let t=176;t<280;t+=16)consumeCircleDrag(s,t,.016);
 updateCircleDrag(s,[obs(.15,-.10),null],280,280);d=consumeCircleDrag(s,280,.016);
 assert.ok(Math.abs(d.yaw)<.003&&Math.abs(d.pitch)<.003);
 updateCircleDrag(s,[obs(-.12,.12),null],320,320);d=consumeCircleDrag(s,320,.016);
 assert.ok(d.yaw<0&&d.pitch<0);
});
test('release and missing tracking immediately cancel pending rotation; reacquisition anchors without a jump',()=>{
 const s=createCircleDrag();begin(s);
 updateCircleDrag(s,[obs(.2),null],170);assert.ok(s.pendingYaw>0);
 updateCircleDrag(s,[obs(.2,0,false),null],190);
 assert.deepEqual(consumeCircleDrag(s,190,.016),{yaw:0,pitch:0});
 begin(s,1,220);updateCircleDrag(s,[null,obs(.15)],290);
 updateCircleDrag(s,[null,null],310);
 assert.equal(s.owner,null);assert.deepEqual(consumeCircleDrag(s,310,.016),{yaw:0,pitch:0});
});
test('coordinate changes, tracking jumps and stale packets cannot spin the camera',()=>{
 const s=createCircleDrag();begin(s);
 updateCircleDrag(s,[obs(.5,0,true,'camera'),null],170);
 assert.deepEqual(consumeCircleDrag(s,170,.016),{yaw:0,pitch:0});
 updateCircleDrag(s,[obs(-.8,0,true,'camera'),null],200);
 assert.deepEqual(consumeCircleDrag(s,200,.016),{yaw:0,pitch:0});
 updateCircleDrag(s,[obs(-.6,0,true,'camera'),null],250,700);
 assert.equal(s.owner,null);
 assert.deepEqual(consumeCircleDrag(s,700,.016),{yaw:0,pitch:0});
});
test('stops when inference stalls; reset cancels pending view movement',()=>{
 const s=createCircleDrag();begin(s);updateCircleDrag(s,[obs(.2),null],170);
 assert.deepEqual(consumeCircleDrag(s,490,.016),{yaw:0,pitch:0});
 assert.equal(s.owner,null);
 begin(s,0,600);updateCircleDrag(s,[obs(.2),null],670);
 cancelCircleDrag(s);assert.deepEqual(consumeCircleDrag(s,671,.016),{yaw:0,pitch:0});
});

test('default horizontal drag can turn a full 360 degrees with about 1.25 shoulder widths',()=>{
 const s=createCircleDrag();begin(s);
 let yaw=0;
 for(let i=1;i<=8;i++){
  const t=130+i*65;updateCircleDrag(s,[obs(i*.16),null],t,t);
  yaw+=consumeCircleDrag(s,t,.065).yaw;
 }
 for(let i=1;i<=7;i++)yaw+=consumeCircleDrag(s,650+i*16,.016).yaw;
 assert.ok(yaw>2*Math.PI, 'yaw='+yaw);
});
test('turn sensitivity is adjustable and higher horizontal gain does not amplify tiny jitter',()=>{
 const drag=(gain)=>{
  const s=createCircleDrag();begin(s);updateCircleDrag(s,[obs(.15),null],170,170,gain);
  return s.pendingYaw;
 };
 assert.ok(drag(1.15)>drag(.40)*2);
 const s=createCircleDrag();begin(s);
 for(let i=0;i<10;i++){
  const t=150+i*35;updateCircleDrag(s,[obs(i%2===0?.005:-.005),null],t,t,2.2);
  assert.equal(consumeCircleDrag(s,t,.035).yaw,0);
 }
});
