import test from 'node:test';
import assert from 'node:assert/strict';
import {LEVELS,createComplexFloor,getInteraction,stepPower,togglePower,atElevator} from '../facility-expansion.js';
import {blocked,zoneKey,doorBlocked,toggleDoor,stepDoors,moveInFacility,createWalker,stepWalker} from '../facility-core.js';
for(const spec of LEVELS){
 test(spec.code+' connectivity: all zones and door thresholds reachable once doors are opened',()=>{
  const f=createComplexFloor(spec.id);for(const d of f.doors)d.open=d.target=1;
  const S=.25,key=(x,z)=>x+','+z,ix=Math.round(f.spawn.x/S),iz=Math.round(f.spawn.z/S),q=[[ix,iz]],visited=new Set([key(ix,iz)]),zones=new Set();
  for(let i=0;i<q.length;i++){const [x,z]=q[i];zones.add(zoneKey(f,x*S,z*S));for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=z+dz,k=key(a,b);if(!visited.has(k)&&!blocked(f,a*S,b*S,.28,true)){visited.add(k);q.push([a,b]);}}}
  assert.equal(zones.size,new Set(f.cells.map(c=>c.zone)).size);
  for(const d of f.doors)assert.ok(visited.has(key(Math.round(d.x/S),Math.round(d.z/S))),JSON.stringify(d));
 });
 test(spec.code+' all interactions can be targeted from a free location',()=>{
  const f=createComplexFloor(spec.id);for(const d of f.doors)d.open=d.target=1;
  for(const t of f.interactables){let found=false;for(let i=0;i<24&&!found;i++){const a=i*Math.PI/12;for(const dist of [.5,.8,1.25,1.8,2.2]){const p={x:t.x+Math.sin(a)*dist,z:t.z+Math.cos(a)*dist,yaw:a};if(!blocked(f,p.x,p.z,.28,true)&&getInteraction(f,p)?.id===t.id){found=true;break;}}}assert.ok(found,t.kind+' '+t.id);}
 });
 test(spec.code+' lift and crawl duct are physical accessible spaces',()=>{
  const f=createComplexFloor(spec.id);assert.ok(atElevator(f,f.elevator));assert.equal(blocked(f,f.elevator.x,f.elevator.z),false);
  assert.equal(blocked(f,22,22,.28,false),true);assert.equal(blocked(f,22,22,.28,true),false);assert.equal(blocked(f,22,23.2,.28,true),true);
  let p={x:15.35,z:22,crouched:false};moveInFacility(f,p,3,0);assert.ok(p.x<16.01);p.crouched=true;moveInFacility(f,p,3,0);assert.ok(p.x>16);
 });
}
test('a closed door stays closed until interaction; collision matches sliding opening',()=>{
 const f=createComplexFloor(1),d=f.doors.find(d=>!d.vent&&!d.lift&&!d.open);
 assert.ok(d);const p={x:d.x+(d.axis==='z'?.48:0),z:d.z+(d.axis==='x'?.48:0)};
 stepDoors(f,p,.2);assert.equal(d.open,0);assert.equal(doorBlocked(d,d.x,d.z),true);
 assert.ok(toggleDoor(d,p));stepDoors(f,p,.8);assert.equal(d.open,1);assert.equal(doorBlocked(d,d.x,d.z),false);
 assert.equal(toggleDoor(d,p),false);const far={x:d.x+4,z:d.z+4};assert.ok(toggleDoor(d,far));stepDoors(f,far,.3);assert.ok(d.open<1);stepDoors(f,p,.1);assert.equal(d.target,1);
});
test('crouch is retained while inside a low duct even after releasing B',()=>{
 const f=createComplexFloor(1),p={...createWalker(f),x:22,z:22,yaw:0};stepWalker(f,p,{},.05);assert.ok(p.crouched);assert.ok(p.eye<1.68);
});
test('scheduled power loss restores itself; manual emergency mode stays until reset',()=>{
 const f=createComplexFloor(1);assert.equal(stepPower(f,f.power.next+.01),'emergency');assert.equal(stepPower(f,12.1),'normal');assert.equal(togglePower(f),'emergency');assert.equal(stepPower(f,100),'emergency');assert.equal(togglePower(f),'normal');
});
test('all camera feeds are placed in real rooms on their floor, distinct names and locations',()=>{
 for(const l of LEVELS){const f=createComplexFloor(l.id);assert.ok(f.cameras.length>=7);assert.equal(new Set(f.cameras.map(c=>c.name)).size,f.cameras.length);for(const c of f.cameras)assert.equal(zoneKey(f,c.x,c.z),c.zone);}
});
