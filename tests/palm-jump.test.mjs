import test from 'node:test';
import assert from 'node:assert/strict';
import {createPalmJump,updatePalmJump,consumePalmJump,confirmPalmJump,poseJumpPair,palmJumpLabel,palmJumpDescending} from '../palm-jump-core.js';
const pair=(l,r,extra={})=>[{x:-.4,height:l,space:'body',open:true,...extra},{x:.4,height:r,space:'body',open:true,...extra}];
const step=(s,l,r,t,extra)=>updatePalmJump(s,pair(l,r,extra),t,t);
const arm=(s,t=100)=>{for(let i=0;i<=3;i++)step(s,.24,.23,t+i*55);return t+165;};
test('explicit high hold then short lowering gives one virtual jump',()=>{
 const s=createPalmJump();const t=arm(s);assert.equal(s.armed,true);assert.equal(consumePalmJump(s,t),0);
 step(s,.17,.16,t+35);assert.equal(consumePalmJump(s,t+35),0);
 step(s,.01,.02,t+70);assert.ok(consumePalmJump(s,t+70)>4);assert.equal(consumePalmJump(s,t+71),0);
});
test('normal low two-hand rows never arm or suppress movement',()=>{
 const s=createPalmJump();for(let i=0;i<80;i++){const h=-.12-Math.sin(i*.4)*.27;step(s,h,h,100+i*35);assert.equal(s.armed,false);assert.equal(palmJumpDescending(s,100+i*35),false);assert.equal(consumePalmJump(s,100+i*35),0);}
});
test('a brief high pass is not a deliberate jump',()=>{
 const s=createPalmJump();step(s,.25,.24,100);step(s,.1,.09,140);step(s,-.2,-.2,180);assert.equal(consumePalmJump(s,180),0);
});
test('stationary high hands and isolated single-wrist movement cannot jump',()=>{
 const s=createPalmJump();const t=arm(s);step(s,.24,.23,t+100);step(s,-.2,.23,t+150);assert.equal(consumePalmJump(s,t+150),0);
});
test('both wrists can descend a fraction of a second apart',()=>{
 const s=createPalmJump();const t=arm(s);step(s,.04,.18,t+40);step(s,.02,.01,t+80);assert.ok(consumePalmJump(s,t+80)>4);
});
test('brief dropout after hold does not erase preparation; disappearance cannot jump',()=>{
 const s=createPalmJump();const t=arm(s);updatePalmJump(s,[null,null],t+40,t+40);assert.equal(consumePalmJump(s,t+40),0);
 step(s,-.03,-.03,t+80);assert.ok(consumePalmJump(s,t+80)>4);
 const q=createPalmJump();const n=arm(q);updatePalmJump(q,[null,null],n+400,n+400);step(q,-.4,-.4,n+450);assert.equal(consumePalmJump(q,n+450),0);
});
test('alternating wrist visibility still permits a jump from two observed drops',()=>{
 const s=createPalmJump();const t=arm(s);
 updatePalmJump(s,[pair(-.02,0)[0],null],t+45,t+45);assert.equal(consumePalmJump(s,t+45),0);
 updatePalmJump(s,[null,pair(0,-.02)[1]],t+90,t+90);assert.ok(consumePalmJump(s,t+90)>4);
});
test('known held item or stale samples cancel preparation',()=>{
 const s=createPalmJump();const t=arm(s);step(s,.2,.2,t+30,{blocked:true});step(s,-.4,-.4,t+60);assert.equal(consumePalmJump(s,t+60),0);
 const q=createPalmJump();const n=arm(q);updatePalmJump(q,pair(-.1,-.1),n+40,n+450);assert.equal(consumePalmJump(q,n+450),0);
});
test('a new jump requires another deliberate high hold',()=>{
 const s=createPalmJump();const t=arm(s);step(s,.02,.02,t+40);assert.ok(consumePalmJump(s,t+40)>4);confirmPalmJump(s,t+40);
 step(s,-.1,-.1,t+510);step(s,-.3,-.3,t+550);assert.equal(consumePalmJump(s,t+550),0);
 const n=arm(s,t+600);step(s,.02,.02,n+40);assert.ok(consumePalmJump(s,n+40)>4);
});
test('high hold remains armed; chest-level pose does not',()=>{
 const s=createPalmJump(),q=createPalmJump();for(let t=100;t<3100;t+=100){step(s,.25,.24,t);step(q,-.18,-.17,t);}
 assert.match(palmJumpLabel(s,3000),/Ready/);assert.equal(q.armed,false);
 step(s,.02,.01,3100);assert.ok(consumePalmJump(s,3100)>4);
});
test('jump buffer retains confirmed gesture briefly until grounded',()=>{
 const s=createPalmJump();const t=arm(s);step(s,.02,.02,t+50);assert.equal(consumePalmJump(s,t+60,false),0);assert.ok(consumePalmJump(s,t+140,true)>4);assert.equal(consumePalmJump(s,t+141),0);
});
test('raw pose wrists support high hold without detailed hand landmarks',()=>{
 function pose(y){const p=Array.from({length:33},()=>null),v=(x,y)=>({x,y,visibility:.95,presence:.95});p[11]=v(.35,.40);p[12]=v(.65,.40);p[15]=v(.28,y);p[16]=v(.72,y);return p;}
 const s=createPalmJump();for(let t=100;t<=280;t+=60)updatePalmJump(s,poseJumpPair(pose(.30),4/3),t,t);
 updatePalmJump(s,poseJumpPair(pose(.41),4/3),320,320);assert.ok(consumePalmJump(s,320)>4);
 const blocked=poseJumpPair(pose(.4),4/3,[true,false]);assert.equal(blocked[0].blocked,true);
 const low=pose(.4);low[15].visibility=.1;assert.equal(poseJumpPair(low,4/3)[0],null);
});
