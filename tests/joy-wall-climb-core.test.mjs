import test from 'node:test';
import assert from 'node:assert/strict';
import {wallGripTarget,createWallClimb,stepWallClimb} from '../joy-wall-climb-core.js';
import {createRoomState,roomStep,ROOM} from '../joy-room-core.js';
const availability={left:true,right:true};
const cases=[
 [{x:0,y:0,z:ROOM.minZ+.93},0,'z',ROOM.minZ+.058],
 [{x:0,y:0,z:ROOM.maxZ-.93},Math.PI,'z',ROOM.maxZ-.058],
 [{x:ROOM.minX+.93,y:0,z:0},Math.PI/2,'x',ROOM.minX+.058],
 [{x:ROOM.maxX-.93,y:0,z:0},-Math.PI/2,'x',ROOM.maxX-.058]
];
test('both hands can acquire each of the four perimeter walls',()=>{
 for(const [p,yaw,axis,value] of cases)for(const k of ['left','right']){
  const a=wallGripTarget(p,k,yaw,ROOM);assert.ok(a);assert.equal(a.point[axis],value);assert.ok(a.point.y>1.6);
 }
 assert.equal(wallGripTarget({x:0,y:0,z:0},'right',0,ROOM),null);
});
function scenario(pos,yaw=0){
 const s=createRoomState();Object.assign(s.pos,pos);let at=0;
 function step(n,side=null,enabled=true){
  let result;for(let i=0;i<n;i++){at+=16;const buttons={left:side==='left',right:side==='right',available:availability};result=roomStep(s,{dt:.016,at,yaw,allow:false,cameraOn:false,climbControl:{buttons,enabled,mode:'auto'}});}
  return result;
 }
 return {s,step};
}
test('actual room movement alternates hands, raises first, and climbs every wall',()=>{
 for(const [p,yaw] of cases){
  const m=scenario(p,yaw);m.step(1);m.step(4,'right');
  assert.equal(m.s.pos.y,0);assert.equal(m.s.wallClimb.phase,'reach');
  m.step(20,'right');assert.ok(m.s.pos.y>.48);assert.equal(m.s.wallClimb.pulls,1);
  const anchor=m.s.anchors.right;assert.ok(anchor);const point={...anchor.point};
  m.step(3,'right');assert.deepEqual(m.s.anchors.right.point,point);
  m.step(25,'left');assert.equal(m.s.wallClimb.pulls,2);assert.ok(m.s.pos.y>1);
  for(const k of ['right','left','right','left','right'])m.step(25,k);
  assert.ok(m.s.pos.y<=ROOM.maxClimb&&m.s.pos.y>2.5);
 }
});
test('alternating buttons far from a wall cannot create vertical movement',()=>{
 const m=scenario({x:0,y:0,z:0});for(const k of ['left','right','left','right'])m.step(30,k);
 assert.equal(m.s.pos.y,0);assert.equal(m.s.wallClimb.pulls,0);
});
test('release both wall grips long enough and gravity returns avatar to floor',()=>{
 const m=scenario(cases[0][0]);m.step(25,'right');m.step(25,'left');assert.ok(m.s.pos.y>.9);m.step(130);
 assert.equal(m.s.pos.y,0);assert.equal(m.s.climbing,false);
});
test('camera mode requires a real raised-and-lowered controller sample before pulling',()=>{
 const c=createWallClimb(),pos=cases[0][0],buttons={left:false,right:true,available:availability};
 const at=(t,y)=>stepWallClimb(c,{pos,yaw:0,bounds:ROOM,buttons,mode:'camera',dt:.016,hands:{right:{t,y}}});
 at(10,1.2);for(let i=1;i<=4;i++)at(10+i*33,1.2);assert.equal(c.phase,'gesture');
 at(175,1.25);assert.equal(c.phase,'gesture');at(208,1.20);assert.equal(c.phase,'reach');
});

test('fast alternating R/L reaches the ceiling in under one second without uncommanded pulls',()=>{
 const m=scenario(cases[0][0]);
 m.step(1);for(const k of ['right','left','right','left','right'])m.step(12,k);
 assert.ok(m.s.pos.y>=2.95);
 m.step(15,'right');const pulls=m.s.wallClimb.pulls,y=m.s.pos.y;
 assert.ok(pulls<=5);m.step(30,'right');assert.equal(m.s.wallClimb.pulls,pulls);assert.equal(m.s.pos.y,y);
});
