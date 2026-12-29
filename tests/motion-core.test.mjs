import test from 'node:test';
import assert from 'node:assert/strict';
import {faceHeadSignal,poseHeadSignal,headSignal,createHeadControl,updateHeadControl,calibrateHead,getHeadControl,createDualPush,updateDualPush,dualPushSpeed,cancelDualPush} from '../motion-core.js';
const p=(x,y)=>({x,y,visibility:1});
const eyes=[p(.42,.36),p(.58,.36)],nose=p(.50,.44);
const n=faceHeadSignal([...eyes,nose],1);
function h(s,source,signal,t){updateHeadControl(s,source,signal,t,t);}
test('head direction follows mirrored camera signs and small neutral motion is ignored',()=>{
 const s=createHeadControl();h(s,'face',n,100);
 assert.equal(getHeadControl(s,100).yaw,0);
 h(s,'face',{...n,yaw:n.yaw+.025},160);assert.equal(getHeadControl(s,160).yaw,0);
 for(let i=0;i<4;i++)h(s,'face',faceHeadSignal([...eyes,p(.45,.44)],1),220+i*60);
 assert.ok(getHeadControl(s,400).yaw<-.15);
 for(let i=0;i<4;i++)h(s,'face',faceHeadSignal([...eyes,p(.55,.44)],1),460+i*60);
 assert.ok(getHeadControl(s,640).yaw>.15);
});
test('head yaw bounded, neutral stops, missing face switches safely to calibrated pose',()=>{
 const s=createHeadControl();h(s,'face',n,100);h(s,'pose',{yaw:.12,pitch:.46},100);
 for(let t=160;t<400;t+=60)h(s,'face',{yaw:.88,pitch:1.2},t);
 const r=getHeadControl(s,340,1.6);
 assert.ok(r.yaw<=.65&&r.yaw>.5);assert.ok(Math.abs(r.pitch)<=.28);
 h(s,'face',null,400);h(s,'pose',{yaw:.12,pitch:.46},400);
 assert.deepEqual(getHeadControl(s,400),{yaw:0,pitch:0,source:'pose'});
 assert.deepEqual(getHeadControl(s,1000),{yaw:0,pitch:0,source:null});
});
test('head calibration, tilt and camera translation',()=>{
 const s=createHeadControl();h(s,'face',n,100);
 for(let t=160;t<=400;t+=60)h(s,'face',{yaw:.25,pitch:.3},t);
 assert.ok(getHeadControl(s,400).pitch>0);assert.equal(calibrateHead(s,400),1);
 assert.equal(getHeadControl(s,400).yaw,0);
 const shifted=[...eyes,nose].map(q=>p(q.x*.8+.1,q.y*.8+.12));
 const sig=faceHeadSignal(shifted,1);assert.ok(Math.abs(sig.yaw-n.yaw)<1e-10);assert.ok(Math.abs(sig.pitch-n.pitch)<1e-10);
 const a=Math.PI/8,c=p(.5,.36),rot=q=>p(c.x+(q.x-c.x)*Math.cos(a)-(q.y-c.y)*Math.sin(a),c.y+(q.x-c.x)*Math.sin(a)+(q.y-c.y)*Math.cos(a));
 const roll=headSignal(eyes.map(rot),rot(nose),1);assert.ok(Math.abs(roll.yaw-n.yaw)<1e-10);
});
test('pose head signal uses only reliable eyes and nose',()=>{
 const points=Array(33).fill(null);points[2]=eyes[0];points[5]=eyes[1];points[0]=nose;
 assert.ok(poseHeadSignal(points,1));points[5]={...points[5],visibility:.1};assert.equal(poseHeadSignal(points,1),null);
});
const pair=(l,r,y=0)=>[{x:-.35,y,z:l,open:true},{x:.35,y,z:r,open:true}];
const sample=(s,p,t,source='pose')=>updateDualPush(s,source,p,t,t);
test('two-hand push begins forward movement and then fades',()=>{
 const s=createDualPush();sample(s,pair(-.7,-.7),100);
 assert.equal(sample(s,pair(-.67,-.67),160),false);
 assert.equal(sample(s,pair(-.56,-.57),250),true);
 assert.ok(dualPushSpeed(s,250)>1.2);assert.equal(dualPushSpeed(s,760),0);
 assert.equal(s.count,1);
});
test('single arm, separated timing, forward return and down-only do not walk',()=>{
 const s=createDualPush();sample(s,pair(-.7,-.7),100);sample(s,pair(-.53,-.7),200);
 assert.equal(dualPushSpeed(s,210),0);
 sample(s,pair(-.53,-.7),800);sample(s,pair(-.53,-.5),900);
 assert.equal(dualPushSpeed(s,910),0);
 cancelDualPush(s);sample(s,pair(-.5,-.5),1000);sample(s,pair(-.7,-.7),1150);
 assert.equal(dualPushSpeed(s,1150),0);
 cancelDualPush(s);sample(s,pair(-.7,-.7,.2),1250);sample(s,pair(-.7,-.7,-.1),1400);
 assert.equal(dualPushSpeed(s,1400),0);
});
test('continued backward motion is one stroke; forward reset rearms repeat',()=>{
 const s=createDualPush();sample(s,pair(-.75,-.75),100);sample(s,pair(-.55,-.55),200);
 assert.equal(s.count,1);sample(s,pair(-.4,-.4),280);assert.equal(s.count,1);
 sample(s,pair(-.7,-.7),430);assert.equal(dualPushSpeed(s,430),0);
 sample(s,pair(-.5,-.5),580);assert.equal(s.count,2);assert.ok(dualPushSpeed(s,580)>0);
});
test('clap, holding, missing hand, stale packet and switched source cannot generate false push',()=>{
 const s=createDualPush();sample(s,pair(-.7,-.7),100);
 const clap=pair(-.5,-.5);clap[0].x=-.02;clap[1].x=.02;
 assert.equal(sample(s,clap,200),false);assert.equal(dualPushSpeed(s,200),0);
 sample(s,pair(-.7,-.7),300);const held=pair(-.4,-.4);held[1].held=true;
 assert.equal(sample(s,held,400),false);assert.equal(dualPushSpeed(s,400),0);
 sample(s,pair(-.7,-.7),500);assert.equal(sample(s,[null,pair(-.4,-.4)[1]],600),false);
 assert.equal(updateDualPush(s,'pose',pair(-.4,-.4),700,1300),false);
 sample(s,pair(-.7,-.7),1400,'pose');assert.equal(sample(s,pair(-.4,-.4),1500,'hands'),false);
});
