import test from 'node:test';
import assert from 'node:assert/strict';
import {createBodyMotion,updateBodyMotion,crouchAmount,consumeBodyJump,consumeHeadLook} from '../body-motion-core.js';
const p=(x,y,z=0)=>({x,y,z,visibility:1,presence:1});
function pose(d=0,feet=0,head=0){
 const a=Array(33).fill(null);
 [[11,.39,.30+d],[12,.61,.30+d],[23,.43,.54+d],[24,.57,.54+d],[25,.43,.72],[26,.57,.72],[27,.43,.89+feet],[28,.57,.89+feet],[0,.5+head,.16+d],[2,.475,.145+d],[5,.525,.145+d],[9,.48,.19+d],[10,.52,.19+d]].forEach(([i,x,y])=>a[i]=p(x,y));
 return a;
}
test('crouch follows both hips and shoulders and releases on standing',()=>{
 const s=createBodyMotion();updateBodyMotion(s,pose(),0,0);for(let i=1;i<=8;i++)updateBodyMotion(s,pose(.12),i*60,i*60);
 assert.ok(crouchAmount(s,480)>.35);assert.equal(consumeBodyJump(s,480),false);
 for(let i=9;i<=20;i++)updateBodyMotion(s,pose(),i*60,i*60);
 assert.equal(crouchAmount(s,1200),0);
});
test('airborne signal requires both feet, upward torso and fresh observation',()=>{
 const s=createBodyMotion();updateBodyMotion(s,pose(),0,0);updateBodyMotion(s,pose(-.09,-.10),100,100);
 assert.equal(consumeBodyJump(s,110),true);assert.equal(consumeBodyJump(s,115),false);
 const t=createBodyMotion();updateBodyMotion(t,pose(),0,0);
 const a=pose(-.09,-.10);a[28]=null;updateBodyMotion(t,a,100,100);
 assert.equal(consumeBodyJump(t,110),false);
});
test('head turn changes view without continuous spin or stale movement',()=>{
 const s=createBodyMotion();updateBodyMotion(s,pose(),0,0);updateBodyMotion(s,pose(0,0,.022),40,40);
 assert.ok(consumeHeadLook(s,40,.04).yaw>0);
 for(let i=0;i<70;i++)consumeHeadLook(s,50,.05);
 assert.ok(Math.abs(consumeHeadLook(s,60,.05).yaw)<.0001);
 assert.equal(consumeHeadLook(s,500,.05).yaw,0);
 updateBodyMotion(s,pose(0,0,-.02),520,520);
 assert.equal(consumeHeadLook(s,520,.05).yaw,0);
});

test('small alternating landmark noise does not move camera',()=>{
 const s=createBodyMotion();updateBodyMotion(s,pose(),0,0);
 for(let i=1;i<30;i++){
  updateBodyMotion(s,pose((i%2?.003:-.003),0,i%2?.002:-.002),i*40,i*40);
  const d=consumeHeadLook(s,i*40,.04);
  assert.equal(d.yaw,0);assert.equal(d.pitch,0);assert.equal(crouchAmount(s,i*40),0);
 }
});
test('single bad face sample is rejected after stable calibration',()=>{
 const s=createBodyMotion();
 for(let i=0;i<5;i++)updateBodyMotion(s,pose(),i*40,i*40);
 updateBodyMotion(s,pose(0,0,.04),200,200);
 assert.equal(consumeHeadLook(s,200,.04).yaw,0);
 updateBodyMotion(s,pose(),240,240);assert.equal(consumeHeadLook(s,240,.04).yaw,0);
});
test('head steering keeps turning while intentionally deflected and stops on neutral or loss',async()=>{
 const {consumeHeadSteering}=await import('../body-motion-core.js');
 const s=createBodyMotion();updateBodyMotion(s,pose(),0,0);
 let angle=0;for(let i=1;i<30;i++){updateBodyMotion(s,pose(0,0,.025),i*40,i*40);angle+=consumeHeadSteering(s,i*40,.04,1).yaw;}
 assert.ok(angle>1);
 for(let i=30;i<55;i++){updateBodyMotion(s,pose(),i*40,i*40);consumeHeadSteering(s,i*40,.04);}
 assert.equal(consumeHeadSteering(s,2200,.04).yaw,0);
 assert.equal(consumeHeadSteering(s,2600,.04).yaw,0);
});
test('ears can provide yaw even when eye landmarks are lost',async()=>{
 const {headSignal}=await import('../body-motion-core.js');const a=pose();a[2]=null;a[5]=null;a[7]=p(.42,.15);a[8]=p(.58,.15);a[0]=p(.55,.16);
 assert.ok(headSignal(a)[0]>.2);
});

test('game can track body movement without evaluating head steering',()=>{
 const s=createBodyMotion();updateBodyMotion(s,pose(),0,0,4/3,false);
 updateBodyMotion(s,pose(0,0,.04),80,80,4/3,false);
 assert.equal(s.headSeen,-Infinity);
 assert.equal(consumeHeadLook(s,80,.04).yaw,0);
 assert.ok(s.base);
});
test('independent airborne detector can use a short rise sequence even with knees cropped',()=>{
 const s=createBodyMotion();const a=pose();a[25]=a[26]=null;updateBodyMotion(s,a,0,0);
 for(let i=1;i<=3;i++){const b=pose(-i*.016,-i*.016);b[25]=b[26]=null;updateBodyMotion(s,b,i*70,i*70);}
 assert.equal(consumeBodyJump(s,210),true);
});
test('alternating ankles, torso translation and crouching cannot generate an airborne event',()=>{
 const s=createBodyMotion();updateBodyMotion(s,pose(),0,0);
 const b=pose(-.045,-.07);b[28].y=.89;updateBodyMotion(s,b,70,70);assert.equal(consumeBodyJump(s,70),false);
 const c=pose(-.06,-.065);for(const q of c)if(q)q.x+=.09;
 updateBodyMotion(s,c,130,130);assert.equal(consumeBodyJump(s,130),false);
});
