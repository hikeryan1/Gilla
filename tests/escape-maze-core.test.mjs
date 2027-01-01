import test from 'node:test';
import assert from 'node:assert/strict';
import {createMaze,PLAYER_RADIUS,HUNTER_RADIUS,BOT_RADIUS} from '../escape-maze-core.js';
import {createRoomState,roomStep} from '../joy-room-core.js';
const d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
test('deterministic original maze has connected wide routes and extra narrow shortcuts',()=>{
 const a=createMaze(),b=createMaze();
 assert.deepEqual(a.walls,b.walls);assert.equal(a.count,81);
 assert.ok(a.distances(a.spawnCell,HUNTER_RADIUS).every(Number.isFinite));
 assert.ok(a.doors.filter(p=>p.type==='narrow').length>=15);
 for(const door of a.doors.filter(p=>p.type==='narrow')){
  assert.ok(a.adjacent(door.a,PLAYER_RADIUS).includes(door.b));
  assert.ok(a.adjacent(door.a,BOT_RADIUS).includes(door.b));
  assert.ok(!a.adjacent(door.a,HUNTER_RADIUS).includes(door.b));
 }
});
test('every narrow doorway physically passes small characters but blocks hunter at speed',()=>{
 const m=createMaze();
 for(const p of m.doors.filter(p=>p.type==='narrow')){
  const a=m.center(p.a),b=m.center(p.b);
  assert.ok(d(m.resolve(a,b,PLAYER_RADIUS),b)<.01);
  assert.ok(d(m.resolve(a,b,BOT_RADIUS),b)<.01);
  const h=m.resolve(a,b,HUNTER_RADIUS);
  assert.ok(d(h,b)>1);assert.equal(m.cellOf(h),p.a);
 }
});
test('closed maze walls block motion and sight, and open wide passages fit the creature',()=>{
 const m=createMaze();let closed=0;
 for(let a=0;a<m.count;a++)for(const b of [a+1,a+9]){
  if(b>=m.count||b===a+1&&Math.floor(b/9)!==Math.floor(a/9))continue;
  if(!m.adjacent(a,PLAYER_RADIUS).includes(b)){closed++;assert.ok(!m.line(m.center(a),m.center(b)));assert.equal(m.cellOf(m.resolve(m.center(a),m.center(b),PLAYER_RADIUS)),a);}
 }
 assert.ok(closed>20);
 for(const p of m.doors.filter(p=>p.type==='wide'))assert.ok(d(m.resolve(m.center(p.a),m.center(p.b),HUNTER_RADIUS),m.center(p.b))<.01);
});
test('button locomotion travels in the procedural maze without crossing boundaries',()=>{
 const m=createMaze(),s=createRoomState();Object.assign(s.pos,m.center(m.spawnCell));
 const a=m.center(m.spawnCell),b=m.center(m.adjacent(m.spawnCell,PLAYER_RADIUS)[0]),yaw=Math.atan2(a.x-b.x,a.z-b.z),available={left:true,right:true};
 for(let i=0;i<100;i++){
  const tr={left:i%15===8,right:true,available};
  roomStep(s,{at:i*1000/60,dt:1/60,yaw,trigger:tr,cameraOn:false,environment:m.environment,buttonControl:{mode:'dual',profile:'rhythm',enabled:true,trigger:tr},sensitivity:1.65});
  assert.ok(m.clear(s.pos,PLAYER_RADIUS));
 }assert.ok(s.travel>.7);assert.ok(s.hopCount>0);
});
