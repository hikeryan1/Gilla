import test from 'node:test';
import assert from 'node:assert/strict';
import {createComplexFloor,LEVELS,getInteraction} from '../facility-expansion.js';
import {createWalker,blocked,stepDoors,zoneKey} from '../facility-core.js';
import {ROUND_TIME,HUNTER_RADIUS,buildNavigation,navigate,clearLine,createRound,startRound,stepRound,sprintAllowed,updateStamina,canSee,addHidingSpots,enterHiding,leaveHiding,deployDecoy,timerText} from '../survival-core.js';
const makeFloors=()=>new Map(LEVELS.map(l=>{const f=createComplexFloor(l.id);addHidingSpots(f);return [l.id,f]}));
test('the only win condition is 120 active seconds; background/pause does not count',()=>{
 const f=makeFloors(),p=createWalker(f.get(1)),r=startRound(createRound(f));
 assert.equal(ROUND_TIME,120);assert.equal(timerText(r.remaining),'02:00');
 r.hunter.level=2;
 for(let i=0;i<180;i++)stepRound(r,f,p,1,.2,{paused:true});
 assert.equal(r.elapsed,0);
 // A crouched player inside the crawl duct cannot be reached by the Warden.
 Object.assign(p,{x:22,z:22,crouched:true});r.hunter.level=1;
 for(let i=0;i<599;i++){stepDoors(f.get(1),p,.2);stepRound(r,f,p,1,.2,{distance:0,flashlight:false});}
 assert.equal(r.phase,'active');assert.ok(r.remaining>.19&&r.remaining<.21);
 stepRound(r,f,p,1,.2);assert.equal(r.phase,'won');assert.equal(r.remaining,0);
});
test('stamina drains while sprinting, never goes negative and regenerates on rest',()=>{
 const r=startRound(createRound(makeFloors()));assert.equal(sprintAllowed(r,true),true);for(let i=0;i<12;i++)updateStamina(r,1,true,true);
 assert.equal(r.stamina,0);assert.equal(r.exhausted,true);assert.equal(sprintAllowed(r,true),false);
 for(let i=0;i<3;i++)updateStamina(r,1,false,false);assert.equal(r.exhausted,false);assert.equal(sprintAllowed(r,true),true);
});
test('all floors have paths respecting walls, furniture and non-traversable ducts',()=>{
 for(const l of makeFloors().values()){
  const nav=buildNavigation(l);assert.ok(nav.free.length>2500);assert.ok(nav.free.every(p=>zoneKey(l,p.x,p.z)!=='V'));
  const room=l.cells.find(c=>c.zone==='A'),path=navigate(nav,l.elevator,room);assert.ok(path.length>0);
  let prior=l.elevator;for(const p of path){assert.ok(clearLine(l,prior,p,HUNTER_RADIUS,false,true));prior=p;}
 }
});
test('closed doors and walls occlude the creature; open door allows sight',()=>{
 const f=makeFloors().get(1),d=f.doors.find(d=>d.x===12&&d.z===10);
 const a={x:10.9,z:10,yaw:-Math.PI/2},b={x:13.1,z:10};d.open=d.target=0;assert.equal(canSee(f,a,b,true),false);d.open=d.target=1;assert.equal(canSee(f,a,b,true),true);
 assert.equal(canSee(f,a,{x:22,z:22},true),false);
});
test('patrol actually moves, opens doors and discovers a stationary exposed player',()=>{
 const f=makeFloors(),r=startRound(createRound(f,7)),p=createWalker(f.get(1)),start={...r.hunter};
 for(let i=0;i<900&&r.phase==='active';i++){stepDoors(f.get(1),p,.1);stepRound(r,f,p,1,.1,{flashlight:true,distance:0});}
 assert.ok(Math.hypot(r.hunter.x-start.x,r.hunter.z-start.z)>5);
 assert.equal(r.phase,'lost');assert.ok(r.elapsed>5&&r.elapsed<90);
});
test('Warden follows the lift to another sublevel without warping to the player position',()=>{
 const f=makeFloors(),r=startRound(createRound(f,7));const p={x:10,z:10,yaw:0,crouched:false};
 for(let i=0;i<300&&r.hunter.level===1;i++){stepDoors(f.get(2),p,.1);stepRound(r,f,p,2,.1,{flashlight:false,distance:0});}
 assert.equal(r.hunter.level,2);assert.ok(r.elapsed>=5.5);assert.ok(Math.hypot(r.hunter.x-p.x,r.hunter.z-p.z)>10);
});
test('hiding spots are accessible, and entry and exit do not require items',()=>{
 const f=makeFloors();for(const l of f.values()){
  assert.ok(l.hidingSpots.length>=6);for(const spot of l.hidingSpots)assert.equal(blocked(l,spot.x,spot.z,.28,true),false);
 }
 const l=f.get(1),r=startRound(createRound(f)),spot=l.hidingSpots[0],p={x:spot.x+.25,z:spot.z,yaw:0};
 assert.equal(enterHiding(r,l,p,spot,false),true);assert.ok(r.hidden);assert.equal(p.x,spot.x);assert.equal(leaveHiding(r,p),true);assert.equal(r.hidden,null);
});
test('noise emitter is optional, finite and expires',()=>{
 const f=makeFloors(),l=f.get(1),p=createWalker(l),r=startRound(createRound(f));assert.equal(deployDecoy(r,l,p),true);assert.equal(r.decoys,1);assert.equal(r.decoy.level,1);
 assert.equal(deployDecoy(r,l,p),true);assert.equal(r.decoys,0);assert.equal(deployDecoy(r,l,p),false);
 r.hunter.level=3;for(let i=0;i<30;i++)stepRound(r,f,p,1,.25,{flashlight:false});assert.equal(r.decoy,null);
});
