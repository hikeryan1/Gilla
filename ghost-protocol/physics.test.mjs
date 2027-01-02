import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collides,move,movement,yawTo,nearestInteract,cameraSafeDistance} from './physics.js';
test('lobby entrance is walkable and room bounds stop the player',()=>{let p={x:0,z:17.8};move(p,0,-10,.32,[]);assert.equal(collides(p.x,p.z,.32,[]),false);assert.ok(Math.abs(p.z-7.8)<1e-8);move(p,0,100,.32,[]);assert.ok(p.z<=22.98);});
test('furniture blocks movement and prevents tunneling',()=>{let p={x:0,z:1};const b=[{x:0,z:-1,w:2,d:1}];move(p,0,-10,.32,b);assert.equal(collides(p.x,p.z,.32,b),false);assert.ok(p.z>-.18);});
test('camera-relative movement and diagonal speed',()=>{const f=movement(0,0,1);assert.equal(f.z,-1);assert.ok(Math.abs(f.x)<1e-8);const d=movement(1,1,1);assert.ok(Math.abs(Math.hypot(d.x,d.z)-1)<1e-8);});
test('camera avoids walls near the entry',()=>assert.ok(cameraSafeDistance({x:0,z:22},{x:0,z:1},4.2,[])<1.3));
test('interactions only appear within reach',()=>{const s=[{x:3,z:0,label:'Reception'},{x:10,z:0,label:'Elevator'}];assert.equal(nearestInteract({x:0,z:0},s).label,'Reception');assert.equal(nearestInteract({x:-5,z:0},s),null);});
test('turn smoothing takes the shortest direction',()=>assert.ok(Math.abs(yawTo(3.1,-3.1,1)-3.183185307)<1e-7));
