import test from 'node:test';
import assert from 'node:assert/strict';
import {createRowDrive,updateRowDrive,consumeRowDrive,horizontalPalm,createWallPush,virtualWallPush,virtualWallHolds,ROW_MAX_SPEED} from '../row-drive-core.js';
const palm=(depth,extra={})=>({x:.4,y:-.4,depth,open:true,horizontal:true,space:'body',...extra});
function advance(s,depths,start=100,side=0,interval=40){
 depths.forEach((d,i)=>{const pair=[null,null];pair[side]=palm(d);pair[1-side]=palm(1);const t=start+i*interval;updateRowDrive(s,pair,t);consumeRowDrive(s,t,.016);});
}
test('a single small confident backward stroke begins on the first moving sample',()=>{
 const s=createRowDrive();updateRowDrive(s,[palm(0),null],100);updateRowDrive(s,[palm(.025),null],133);
 assert.equal(s.count,1);assert.ok(consumeRowDrive(s,134,.016)>0);
});
test('stationary palms and forward recovery do not count additional strokes',()=>{
 const s=createRowDrive();advance(s,[0,.02,.045,.075,.11]);assert.equal(s.count,1);assert.ok(consumeRowDrive(s,260,.016)>.01);
 advance(s,[.11,.11,.11,.11,.08,.04,0],300);assert.equal(s.count,1);assert.equal(s.speed>0,true);assert.equal(consumeRowDrive(s,1400,.016),0);
});
test('repeated same-hand strokes are allowed with the other hand visible',()=>{
 const s=createRowDrive();advance(s,[0,.025,.055,.09,.05,.01,0,.025,.055,.09]);assert.equal(s.count,2);
});
test('alternate hands and simultaneous two-hand pushing both work',()=>{
 const s=createRowDrive();[[0,.1],[.025,.1],[.055,.1],[.09,.1],[.085,.07],[.05,.03],[.01,.005],[.01,.03],[.01,.055],[.01,.09]].forEach(([l,r],i)=>updateRowDrive(s,[palm(l),palm(r)],100+i*40));assert.equal(s.count,2);
 const both=createRowDrive(),single=createRowDrive();[0,.025,.055,.09].forEach((d,i)=>{updateRowDrive(both,[palm(d),palm(d)],100+i*40);updateRowDrive(single,[palm(d),palm(0)],100+i*40);});
 assert.equal(both.count,2);assert.equal(both.lastSide,'both');assert.ok(both.targetSpeed>single.targetSpeed*1.5);
});
test('faster short strokes accelerate more than same-length slower strokes',()=>{
 const fast=createRowDrive(),slow=createRowDrive();advance(fast,[0,.025,.05,.075],100,0,25);advance(slow,[0,.025,.05,.075],100,0,85);
 assert.ok(fast.targetSpeed>slow.targetSpeed*1.15);
});
test('render-rate momentum ramps and decays instead of stepping at every camera packet',()=>{
 const s=createRowDrive();updateRowDrive(s,[palm(0),null],100);updateRowDrive(s,[palm(.07),null],130);
 const target=s.targetSpeed,d1=consumeRowDrive(s,131,1/60),d2=consumeRowDrive(s,148,1/60),d3=consumeRowDrive(s,165,1/60);
 assert.ok(d1>0&&d2>d1&&d3>0);assert.ok(s.speed<target);
 let last=s.speed;for(let t=250;t<420;t+=16){consumeRowDrive(s,t,.016);assert.ok(s.speed<last+.08);last=s.speed;}
 assert.equal(consumeRowDrive(s,800,.016),0);
});
test('fist, vertical palm, pointing, and lateral clap cannot drive forward',()=>{
 for(const extra of [{open:false},{horizontal:false},{blocked:true}]){
  const s=createRowDrive();[0,.03,.07,.12].forEach((d,i)=>updateRowDrive(s,[palm(d,extra),null],100+i*40));assert.equal(s.count,0);
 }
 const s=createRowDrive();[0,.05,.10,.15].forEach((x,i)=>updateRowDrive(s,[palm(.2,{x}),palm(.2,{x:-x})],100+i*40));assert.equal(s.targetSpeed,0);
});
test('small balanced tracking jitter cannot accumulate a stroke',()=>{
 const s=createRowDrive();for(let i=0;i<60;i++)updateRowDrive(s,[palm(.2+Math.sin(i)*.003),null],100+i*33);assert.equal(s.count,0);
});
test('gain is bounded and stale or changed coordinate frames do not launch',()=>{
 const s=createRowDrive();[0,.06,.12,.18,.24,.3,.36,.42].forEach((d,i)=>updateRowDrive(s,[palm(d),palm(d)],100+i*40,100+i*40,100));assert.ok(s.targetSpeed<=ROW_MAX_SPEED);
 assert.equal(consumeRowDrive(s,1000,.016),0);
 const x=createRowDrive();updateRowDrive(x,[palm(0),null],100);updateRowDrive(x,[palm(.3,{space:'image'}),null],140);assert.equal(x.count,0);
});
test('horizontal 3D palm classification rejects a vertical palm',()=>{
 const pts=Array.from({length:21},()=>({x:0,y:0,z:0}));pts[5]={x:-.04,y:0,z:-.09};pts[17]={x:.04,y:0,z:-.09};pts[9]={x:0,y:0,z:-.1};
 assert.equal(horizontalPalm(null,pts),true);assert.equal(horizontalPalm(null,pts.map(p=>({x:p.x,y:p.z,z:p.y}))),false);
});
test('virtual wall impulse requires contact and new intentional movement; can grip corridor walls',()=>{
 const s=createWallPush(),box={min:{x:0,y:0,z:-3},max:{x:.2,y:4,z:3},ref:null},hit={box,normal:{x:-1,y:0,z:0},into:.03};
 assert.equal(virtualWallPush(s,[hit],{x:0,y:0,z:0},100,100),null);
 const p=virtualWallPush(s,[hit],{x:.6,y:0,z:0},140,140);assert.ok(p.x<0&&p.lift>0);
 assert.equal(virtualWallPush(s,[hit],{x:1,y:0,z:0},180,180),null);
 assert.ok(virtualWallHolds({x:-.08,y:1,z:0},[box]).length);
});
