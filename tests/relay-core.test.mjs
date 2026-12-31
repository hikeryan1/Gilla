import test from 'node:test';
import assert from 'node:assert/strict';
import {MAP,SIDE,SPAWN,RELAYS,NOTES,EXIT,CLIMB_PANEL,cell,tile,walkable,fits,resolveCollision,lineClear,pathBetween,relayEnvironment,createRelayGame,startRelay,powerCount,nearestAction,interactRelay,dropCell,deployBeacon,stepRelay,setPaused,timeLabel} from '../relay-core.js';
import {createRoomState,roomStep,resetRoom} from '../joy-room-core.js';
const center=p=>({x:p.x,y:0,z:p.z});
const game=(difficulty='patrol')=>{const s=createRelayGame(difficulty);startRelay(s,difficulty);return s;};
test('the designed station is rectangular and every open floor tile can be reached from spawn',()=>{
 assert.equal(MAP.length,SIDE);assert.ok(MAP.every(r=>r.length===SIDE));
 for(let r=0;r<SIDE;r++)for(let c=0;c<SIDE;c++)if(walkable(c,r))assert.ok(pathBetween(SPAWN,cell(c,r)).length>0,`${c},${r}`);
});
test('all cells, socket consoles, logs, and exit are on reachable tiles',()=>{
 for(const p of [...RELAYS.flatMap(r=>[r.fuse,r.socket]),...NOTES,EXIT]){
  assert.ok(fits(p,.05));assert.ok(pathBetween(SPAWN,p).length>0);
 }
});
test('fast multi-cell movement cannot tunnel through an intervening wall',()=>{
 const from=cell(5,6),to=cell(7,6),p=resolveCollision(from,to);assert.ok(p.x<cell(6,6).x-1.50);assert.ok(fits(p));assert.equal(lineClear(from,to),false);
});
test('oblique motion slides along a wall but never enters solid tiles',()=>{
 const a=cell(5,6),p=resolveCollision(a,{x:a.x+7,z:a.z+2.5,y:.2});
 assert.ok(fits(p));assert.ok(p.z>a.z);assert.equal(p.y,.2);
});
test('BFS routes around solids and only includes orthogonally adjacent walkable cells',()=>{
 const p=pathBetween(cell(2,2),cell(12,8));assert.ok(p.length>5);
 for(let i=1;i<p.length;i++){assert.ok(walkable(tile(p[i]).c,tile(p[i]).r));assert.equal(Math.abs(p[i].x-p[i-1].x)+Math.abs(p[i].z-p[i-1].z),3);}
});
test('menu state cannot pick up items or advance simulation before starting',()=>{
 const s=createRelayGame();assert.equal(interactRelay(s,center(RELAYS[0].fuse),0),null);stepRelay(s,{player:SPAWN,dt:.05});assert.equal(s.elapsed,0);
});
test('full campaign: retrieve each distinct cell, power matching sockets, then escape',()=>{
 const s=game('explore');
 assert.equal(interactRelay(s,center(EXIT),0).kind,'exit');assert.equal(s.status,'playing');
 for(const r of RELAYS){
  assert.equal(interactRelay(s,center(r.fuse),0).kind,'pickup');assert.equal(s.carry,r.id);assert.equal(s.items[r.id],null);
  const a=interactRelay(s,center(r.socket),0);assert.equal(a.kind,'socket');assert.equal(s.relays[r.id],true);assert.equal(s.carry,null);
 }
 assert.equal(powerCount(s),3);assert.equal(interactRelay(s,center(EXIT),0).kind,'exit');assert.equal(s.status,'escaped');
});
test('wrong cells do not power sockets or disappear',()=>{
 const s=game();interactRelay(s,center(RELAYS[0].fuse));interactRelay(s,center(RELAYS[1].socket));
 assert.equal(s.carry,RELAYS[0].id);assert.equal(powerCount(s),0);assert.equal(s.relays[RELAYS[1].id],false);
});
test('one-slot inventory cannot consume a second item',()=>{
 const s=game();interactRelay(s,center(RELAYS[0].fuse));interactRelay(s,center(RELAYS[1].fuse));
 assert.equal(s.carry,RELAYS[0].id);assert.ok(s.items[RELAYS[1].id]);
});
test('dropping a cell next to a wall places it on a walkable reachable floor',()=>{
 const s=game();interactRelay(s,center(RELAYS[0].fuse));const p=cell(5,6);
 assert.equal(dropCell(s,p,-Math.PI/2),true);const dropped=s.items[RELAYS[0].id];assert.ok(fits(dropped,.18));assert.ok(pathBetween(SPAWN,dropped).length);assert.equal(s.carry,null);
});
test('interaction is range, view-direction and wall limited',()=>{
 const s=game();assert.equal(nearestAction(s,SPAWN),null);
 const p=center(RELAYS[0].fuse);assert.equal(nearestAction(s,{...p,z:p.z+1.5},0).kind,'pickup');assert.equal(nearestAction(s,{...p,z:p.z+1.5},Math.PI),null);
});
test('logs are one-time collectible and the elevated log requires climbing',()=>{
 const s=game();interactRelay(s,center(NOTES[0]));assert.equal(s.notes.length,1);interactRelay(s,center(NOTES[0]));assert.equal(s.notes.length,1);
 const p={x:CLIMB_PANEL.x,y:0,z:CLIMB_PANEL.z+.5};assert.equal(nearestAction(s,p,0).kind,'climbhint');
 p.y=1.1;assert.equal(nearestAction(s,p,0).kind,'note');interactRelay(s,p,0);assert.ok(s.notes.includes('log3'));
});
test('checkpoint updates after matching socket and retains prior progress',()=>{
 const s=game();const r=RELAYS[0];interactRelay(s,center(r.fuse));const p=center(r.socket);interactRelay(s,p);
 assert.deepEqual(s.checkpoint,p);assert.equal(powerCount(s),1);
});
test('beacon deploy is bounded, finite, and cannot use nonexistent charges',()=>{
 const s=game();assert.equal(deployBeacon(s,SPAWN,0),true);assert.ok(fits(s.beacon,.18));assert.equal(s.beacons,1);assert.equal(deployBeacon(s,SPAWN,0),true);assert.equal(deployBeacon(s,SPAWN,0),false);
 for(let i=0;i<90;i++)stepRelay(s,{player:SPAWN,dt:.065});assert.equal(s.beacon,null);
});
test('explore mode never spawns an active sentinel',()=>{
 const s=game('explore');s.elapsed=60;s.relays.amber=true;
 for(let i=0;i<100;i++)assert.equal(stepRelay(s,{player:SPAWN,dt:.06,hopCount:i}),null);
 assert.equal(s.enemy.mode,'dormant');assert.equal(s.alert,0);assert.equal(s.catches,0);
});
test('sentinel searches when a visible player is close, but not through walls',()=>{
 const s=game();s.elapsed=35;s.grace=0;s.enemy.pos=cell(9,6);s.enemy.mode='patrol';
 const p={...cell(8,6),y:0};stepRelay(s,{player:p,dt:.05});assert.equal(s.enemy.mode,'search');
 const w=game();w.elapsed=35;w.grace=0;w.enemy.pos=cell(7,6);w.enemy.mode='patrol';stepRelay(w,{player:{...cell(5,6),y:0},dt:.05});assert.equal(w.enemy.mode,'patrol');
});
test('deployed beacon redirects sentinel without damaging it',()=>{
 const s=game();s.elapsed=35;s.grace=0;s.enemy.pos=cell(9,6);s.enemy.mode='patrol';deployBeacon(s,cell(10,6),0);
 for(let i=0;i<8;i++)stepRelay(s,{player:SPAWN,dt:.05});assert.equal(s.enemy.mode,'investigate');
});
test('sentinel returns player to checkpoint on close contact and preserves repair progress',()=>{
 const s=game();s.elapsed=35;s.grace=0;s.relays.amber=true;s.checkpoint=center(RELAYS[0].socket);s.enemy.pos={...SPAWN};s.enemy.mode='patrol';
 const r=stepRelay(s,{player:SPAWN,dt:.05});assert.deepEqual(r.reset,s.checkpoint);assert.equal(s.catches,1);assert.equal(powerCount(s),1);assert.ok(s.grace>0);
});
test('paused and escaped states do not advance danger or timer',()=>{
 const s=game();setPaused(s,true);stepRelay(s,{player:SPAWN,dt:.05});assert.equal(s.elapsed,0);
 setPaused(s,false);stepRelay(s,{player:SPAWN,dt:.05});assert.equal(s.elapsed,.05);
 s.status='escaped';stepRelay(s,{player:SPAWN,dt:.05});assert.equal(s.elapsed,.05);assert.equal(timeLabel(67),'01:07');
});
test('camera-free assist creates a bounded virtual hop in custom station geometry',()=>{
 const s=createRoomState();Object.assign(s.pos,SPAWN);
 for(let i=0;i<12;i++)roomStep(s,{at:i*33,dt:1/30,allow:false,assistAllowed:true,assist:{yaw:0},environment:relayEnvironment});
 assert.ok(s.pos.z<SPAWN.z);assert.ok(s.hopCount>=1);assert.ok(fits(s.pos));
 for(let i=12;i<40;i++)roomStep(s,{at:i*33,dt:1/30,allow:false,assistAllowed:true,environment:relayEnvironment});assert.equal(s.pos.y,0);assert.ok(!s.hop);
});
test('virtual assist can climb the marked maintenance wall without camera input',()=>{
 const s=createRoomState();Object.assign(s.pos,{x:CLIMB_PANEL.x,z:CLIMB_PANEL.z+.6,y:0});
 for(let i=0;i<25;i++)roomStep(s,{at:i*33,dt:1/30,yaw:0,allow:false,assistAllowed:true,assist:{climb:true},environment:relayEnvironment});
 assert.ok(s.pos.y>.75);assert.ok(s.climbing);
});
test('virtual hops cannot tunnel through room walls even at high strength',()=>{
 const s=createRoomState();Object.assign(s.pos,{...cell(5,6),y:0});
 for(let i=0;i<90;i++)roomStep(s,{at:i*33,dt:1/30,allow:false,assistAllowed:true,assist:{yaw:-Math.PI/2,gain:1.65},environment:relayEnvironment});
 assert.ok(fits(s.pos));assert.ok(s.pos.x<cell(6,6).x-1.5);
});

import {saveSnapshot,restoreSnapshot} from '../relay-core.js';
test('checkpoint snapshot restores completed relays, carried cell, notes and difficulty',()=>{
 const s=game('intense');interactRelay(s,center(RELAYS[0].fuse));interactRelay(s,center(RELAYS[0].socket));
 interactRelay(s,center(RELAYS[1].fuse));interactRelay(s,center(NOTES[0]));s.elapsed=83;
 const restored=restoreSnapshot(JSON.parse(JSON.stringify(saveSnapshot(s))));
 assert.equal(restored.status,'playing');assert.equal(restored.difficulty,'intense');assert.equal(powerCount(restored),1);assert.equal(restored.carry,RELAYS[1].id);
 assert.ok(restored.notes.includes('log1'));assert.equal(restored.elapsed,83);assert.deepEqual(restored.checkpoint,s.checkpoint);
 assert.ok(restored.grace>0);
});
test('invalid or outdated checkpoint data is rejected or safely replaced',()=>{
 assert.equal(restoreSnapshot({version:0}),null);
 const s=restoreSnapshot({version:1,difficulty:'explore',checkpoint:{x:999,z:999},items:{amber:{x:999,z:999}},beacons:999});
 assert.deepEqual(s.checkpoint,SPAWN);assert.deepEqual(s.items.amber,RELAYS[0].fuse);assert.equal(s.beacons,3);
});
test('solid relay pedestals prevent body penetration while allowing nearby interaction',()=>{
 const p=RELAYS[0].fuse,from={x:p.x,y:0,z:p.z+1.5},to={x:p.x,y:0,z:p.z};
 const resolved=relayEnvironment.resolve(from,to);assert.ok(Math.hypot(resolved.x-p.x,resolved.z-p.z)>=.56);
 assert.equal(nearestAction(game(),resolved,0).kind,'pickup');
});

import {SUPPLIES} from '../relay-core.js';
test('supply packs refill beacon charges once and remain collected in saved runs',()=>{
 const s=game();s.beacons=1;interactRelay(s,center(SUPPLIES[0]));
 assert.equal(s.beacons,2);assert.ok(s.supplies.includes(SUPPLIES[0].id));interactRelay(s,center(SUPPLIES[0]));
 assert.equal(s.beacons,2);assert.ok(restoreSnapshot(saveSnapshot(s)).supplies.includes(SUPPLIES[0].id));
});

import {stationWallContact} from '../relay-core.js';
test('ordinary station wall exposes a real inward-facing normal and a reachable wrist point',()=>{
 const c=cell(5,6),s=createRoomState();Object.assign(s.pos,{x:c.x+1.05,y:0,z:c.z});
 const hit=stationWallContact(s,{x:0,y:1.15,z:-.85},-Math.PI/2);
 assert.ok(hit);assert.equal(hit.climb,false);assert.deepEqual(hit.normal,{x:-1,y:0,z:0});assert.ok(fits(hit.point,.04));
 assert.ok(hit.point.x>s.pos.x);
});
