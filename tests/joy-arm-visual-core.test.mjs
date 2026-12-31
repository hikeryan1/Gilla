import test from 'node:test';
import assert from 'node:assert/strict';
import {createVisualMemory,updateVisualMemory,createHandAlignment,updateHandAlignment,handScreenX,constrainFreeWrist,keepElbowOutside,bodyTrackedWrist,constrainTrackedWrist,trackedActionPose} from '../joy-arm-visual-core.js';
import {createRoomState,roomStep,visualWrist,restHand} from '../joy-room-core.js';
import {createStableArm,solveStableArm} from '../stable-arm-core.js';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const pose=(x,y,z,t)=>({x,y,z,t});
test('controller-only visual tracking keeps the last pose throughout long occlusions',()=>{
 const m=createVisualMemory(),r=restHand('left');let p=r;
 for(let i=0;i<12;i++)p=updateVisualMemory(m,p,pose(-.6,1.6,-1.1,i*33),null,r,i*33,1/30);
 const seen={...p};for(let i=12;i<220;i++)p=updateVisualMemory(m,p,null,null,r,i*33,1/30);
 assert.equal(m.mode,'held');assert.ok(dist(p,seen)<.1);assert.ok(dist(p,r)>.35);
});
test('brief movement prediction is bounded and recovery never teleports',()=>{
 const m=createVisualMemory(),r=restHand('right');let p=r;
 p=updateVisualMemory(m,p,pose(.4,1,-.8,10),null,r,10,1/30);
 p=updateVisualMemory(m,p,pose(.5,1.1,-.8,43),null,r,43,1/30);
 const before=p;for(let t=76;t<500;t+=33)p=updateVisualMemory(m,p,null,null,r,t,1/30);
 assert.ok(dist(p,before)<=.096);const held=p;
 p=updateVisualMemory(m,p,pose(.8,.4,-1.2,510),null,r,510,1/30);
 assert.ok(dist(p,held)<.125);
});
test('a partial position can adjust the visual wrist but cannot drive locomotion even when trigger is held',()=>{
 const s=createRoomState(),trigger={left:true,available:{left:true}};
 const sample=(t,x,y,partial=false)=>({x,y,t,area:.01,visible:true,partial});
 const step=(t,tr)=>roomStep(s,{tracks:{left:tr},neutral:{left:.01},trigger,facing:'environment',dt:1/30,at:t});
 step(10,sample(10,.12,.35));step(43,sample(43,.10,.36));const prior={...s.visualHands.left};
 step(76,sample(76,.025,.42,true));assert.equal(s.hands.left,null);assert.equal(s.hopCount,0);assert.equal(s.contacts.left,null);
 assert.ok(dist(prior,s.visualHands.left)<.1);assert.equal(s.visualMemory.left.mode,'edge');
});
test('camera projection auto aligns once and never changes identity on real crossings',()=>{
 const s=createHandAlignment(),tr=x=>({x,visible:true});
 for(let i=0;i<3;i++)updateHandAlignment(s,tr(.75),tr(.25),'environment');
 assert.equal(s.locked,true);assert.equal(s.flip,true);assert.ok(handScreenX(.75,'environment',s.flip)<.5);
 for(let i=0;i<20;i++)updateHandAlignment(s,tr(.25),tr(.75),'environment');
 assert.equal(s.flip,true);
});
test('arm wrists and elbows stay on their anatomical sides at extreme pitch, aspect and tracked positions',()=>{
 for(const side of ['left','right']){
  const sign=side==='left'?-1:1,shoulder=pose(sign*.31,1.13,.06,0),ik=createStableArm({upper:.73,lower:.72});
  for(const aspect of [.55,1.6,2.6])for(const pitch of [-1.25,0,1.1])for(const x of [-.9,0,.9])for(const y of [.2,1.42,2.1]){
   const target=visualWrist(pose(x,y,-.85,0),{aspect,pitch});
   for(const grip of [0,1]){
    const wrist=constrainFreeWrist(shoulder,target,side,1.45,grip);
    const solved=keepElbowOutside(solveStableArm(ik,shoulder,wrist,{x:sign*.94,y:-.27,z:.14},1/60,sign),side,.73,.72);
    assert.ok(sign*solved.wrist.x>=.139);
    assert.ok(sign*solved.elbow.x>=.104);
    assert.ok(Math.abs(dist(solved.shoulder,solved.elbow)-.73)<1e-7);
    assert.ok(Math.abs(dist(solved.elbow,solved.wrist)-.72)<1e-7);
    if(grip)assert.ok(dist(solved.shoulder,solved.wrist)>1.44);
   }
  }
 }
});
test('ordinary open-arm target has visibly less bend; pressed arm is nearly fully straight',()=>{
 const a=pose(-.31,1.13,.06,0),b=pose(-.4,1.2,-.8,0);
 assert.ok(dist(a,constrainFreeWrist(a,b,'left',1.45,0))>=1.45*.94);
 assert.ok(dist(a,constrainFreeWrist(a,b,'left',1.45,1))>=1.44);
});
test('changing camera horizontal alignment cannot trigger an unintended push',()=>{
 const s=createRoomState(),trigger={left:true,available:{left:true}},track=(t,x,y)=>({x,y,t,visible:true,area:.01});
 roomStep(s,{tracks:{left:track(10,.2,.35)},trigger,neutral:{left:.01},facing:'environment',at:10,dt:1/30});
 roomStep(s,{tracks:{left:track(43,.2,.42)},trigger,neutral:{left:.01},facing:'environment',at:43,dt:1/30,horizontalFlip:true});
 assert.equal(s.hopCount,0);assert.equal(s.contacts.left,null);
});

test('live wrist retargeting preserves bent, lowered, raised and crossed hand positions',()=>{
 const sh=pose(-.31,1.13,.06,0);
 const closeHand=pose(-.30,1.20,-.35,0);
 assert.ok(dist(sh,constrainTrackedWrist(sh,bodyTrackedWrist(closeHand),1.45))<.65);
 const low=constrainTrackedWrist(sh,bodyTrackedWrist(pose(-.22,.73,-.75,0)),1.45);
 const high=constrainTrackedWrist(sh,bodyTrackedWrist(pose(-.22,2.11,-.75,0)),1.45);
 assert.ok(low.y<.25);assert.ok(high.y>2.1);
 const cross=constrainTrackedWrist(sh,bodyTrackedWrist(pose(.30,1.42,-.65,0)),1.45);
 assert.ok(cross.x>0);
 const max=constrainTrackedWrist(sh,bodyTrackedWrist(pose(.925,2.11,-1.45,0)),1.45);
 assert.ok(dist(sh,max)<=1.45);
});
test('when prepared but not pushing, both real controllers remain independently tracked',()=>{
 const s=createRoomState(),trigger={left:false,right:true,available:{left:true,right:true}};
 const step=(t,lx,ly,rx,ry)=>roomStep(s,{tracks:{left:{x:lx,y:ly,t,area:.01,tagId:0,visible:true},right:{x:rx,y:ry,t,area:.01,tagId:1,visible:true}},neutral:{left:.01,right:.01},facing:'environment',at:t,dt:.016,trigger,buttonControl:{mode:'dual',trigger,enabled:true}});
 for(let i=1;i<=15;i++)step(i*16,.25,.5,.75,.5);
 const before={...s.visualHands.left},beforeRight={...s.visualHands.right};
 let out;
 for(let i=16;i<=25;i++)out=step(i*16,.80,.20,.75,.5);
 assert.ok(s.visualHands.left.x-before.x>.9);
 assert.ok(s.visualHands.left.y-before.y>.32);
 assert.ok(dist(beforeRight,s.visualHands.right)<.05);
 assert.equal(s.hopCount,0);
 assert.ok(out.poses.left);
 assert.equal(trackedActionPose(out.poses.left,out.buttonStatus.phase,true,false),null);
 assert.equal(trackedActionPose(out.poses.left,out.buttonStatus.phase,false,false),out.poses.left);
 assert.equal(trackedActionPose(out.poses.left,'down',true,false),out.poses.left);
 assert.equal(trackedActionPose(out.poses.left,'hold',true,true),out.poses.left);
});
test('a new measured tag reaches its next target quickly but keeps a bounded occlusion hold',()=>{
 const m=createVisualMemory(),r=restHand('right');let p=r;
 const a={...pose(.40,1.2,-.75,10),tag:true},b={...pose(.78,1.65,-.75,26),tag:true};
 p=updateVisualMemory(m,p,a,null,r,10,.016);
 for(let i=0;i<4;i++)p=updateVisualMemory(m,p,b,null,r,26+i*16,.016);
 assert.ok(dist(p,b)<.06);
 const seen={...p};for(let i=0;i<100;i++)p=updateVisualMemory(m,p,null,null,r,100+i*16,.016);
 assert.ok(dist(p,seen)<.1);
});
