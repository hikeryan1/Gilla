import test from 'node:test';
import assert from 'node:assert/strict';
import {createRowDrive,updateRowDrive,consumeRowDrive,horizontalPalm,createWallPush,virtualWallPush,virtualWallHolds} from '../row-drive-core.js';
const palm=(depth,extra={})=>({x:.4,y:-.4,depth,open:true,horizontal:true,space:'body',...extra});
const advance=(s,depths,start=100,side=0)=>depths.forEach((d,i)=>{const pair=[null,null];pair[side]=palm(d);pair[1-side]=palm(1);updateRowDrive(s,pair,start+i*40);});
test('small backward open palm strokes move; recovery and stationary palms do not count',()=>{
 const s=createRowDrive();advance(s,[0,.02,.045,.075,.11]);assert.equal(s.count,1);assert.ok(consumeRowDrive(s,260,.016)>.01);
 advance(s,[.11,.11,.11,.11,.08,.04,0],300);assert.equal(s.count,1);assert.equal(s.speed>0,true);assert.equal(consumeRowDrive(s,1000,.016),0);
});
test('alternate hands, not simultaneous pushing',()=>{
 const s=createRowDrive();[[0,.1],[.025,.1],[.055,.1],[.09,.1],[.085,.07],[.05,.03],[.01,.005],[.01,.03],[.01,.055],[.01,.09]].forEach(([l,r],i)=>updateRowDrive(s,[palm(l),palm(r)],100+i*40));assert.equal(s.count,2);
 const simultaneous=createRowDrive();[0,.025,.055,.09].forEach((d,i)=>updateRowDrive(simultaneous,[palm(d),palm(d)],100+i*40));assert.equal(simultaneous.count,0);assert.equal(simultaneous.speed,0);
});
test('fist, vertical palm, pointing, and lateral clap cannot drive forward',()=>{
 for(const extra of [{open:false},{horizontal:false},{blocked:true}]){
  const s=createRowDrive();[0,.03,.07,.12].forEach((d,i)=>updateRowDrive(s,[palm(d,extra),null],100+i*40));assert.equal(s.count,0);
 }
 const s=createRowDrive();[0,.05,.10,.15].forEach((x,i)=>updateRowDrive(s,[palm(.2,{x}),palm(.2,{x:-x})],100+i*40));assert.equal(s.speed,0);
});
test('gain is bounded and stale or changed coordinate frames do not launch',()=>{
 const s=createRowDrive();[0,.06,.12,.18,.24,.3,.36,.42].forEach((d,i)=>updateRowDrive(s,[palm(d),null],100+i*40,100+i*40,100));assert.ok(s.speed<=9);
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
