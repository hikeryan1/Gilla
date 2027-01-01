import test from 'node:test';
import assert from 'node:assert/strict';
import {createFacility,createWalker,moveInFacility,stepWalker,blocked,zoneAt,GRID,ZONES,ROOM_DOORS,adjacent} from '../facility-core.js';
const f=createFacility();
test('all map rows align; layout is deterministic and entrance is free',()=>{
 assert.equal(new Set(GRID.map(r=>r.length)).size,1);assert.deepEqual(createFacility(),f);
 assert.equal(f.cells.length,80);assert.equal(blocked(f,f.spawn.x,f.spawn.z),false);
 assert.equal(zoneAt(f.spawn.x,f.spawn.z).code,'A-01');
});
test('all designed doorways are open and player clearance is sufficient',()=>{
 assert.equal(f.doors.length,ROOM_DOORS.length);
 for(const d of f.doors){
  assert.equal(blocked(f,d.x,d.z),false);
  for(const offset of [-.6,.6])assert.equal(blocked(f,d.x+(d.axis==='x'?offset:0),d.z+(d.axis==='z'?offset:0)),false);
 }
 for(const door of ROOM_DOORS)assert.ok(adjacent(...door));
 assert.equal(adjacent(0,1,0,2),false);
});
test('all nine zones and all door centers are reachable with collision in place',()=>{
 const S=.25,key=(x,z)=>x+','+z,ix=Math.round(f.spawn.x/S),iz=Math.round(f.spawn.z/S),q=[[ix,iz]],visited=new Set([key(ix,iz)]),zones=new Set();
 for(let i=0;i<q.length;i++){
  const [x,z]=q[i],zone=zoneAt(x*S,z*S);if(zone)zones.add(zone.code);
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const a=x+dx,b=z+dz,k=key(a,b);if(!visited.has(k)&&!blocked(f,a*S,b*S)){visited.add(k);q.push([a,b]);}
  }
 }
 assert.equal(zones.size,new Set(f.cells.map(c=>c.zone)).size);
 for(const d of f.doors)assert.ok(visited.has(key(Math.round(d.x/S),Math.round(d.z/S))),JSON.stringify(d));
});
test('walls and props prevent walking through, including high-speed sweeps',()=>{
 const p={x:6.3,z:13.2};moveInFacility(f,p,10,0);assert.ok(p.x<12);assert.equal(blocked(f,p.x,p.z),false);
 const near={x:6.3,z:10};moveInFacility(f,near,-8,0);assert.ok(near.x>5.1);assert.equal(blocked(f,near.x,near.z),false);
 const door={x:6.3,z:10};moveInFacility(f,door,7,0);assert.ok(door.x>12);
});
test('traditional walking follows camera heading, sprint is faster and crouch reduces height',()=>{
 const a=createWalker(f),b=createWalker(f),c=createWalker(f);
 for(let i=0;i<20;i++){stepWalker(f,a,{forward:1},.016);stepWalker(f,b,{forward:1,sprint:true},.016);stepWalker(f,c,{forward:1,crouch:true},.016);}
 assert.ok(a.x>f.spawn.x+.4);assert.ok(b.x>a.x);assert.ok(c.x<a.x);assert.ok(c.eye<a.eye);
});
test('sensitivity affects turning at full stick deflection, looking down is supported',()=>{
 const a=createWalker(f),b=createWalker(f);
 for(let i=0;i<10;i++){stepWalker(f,a,{lookX:1,lookY:-1,sensitivity:.4},.05);stepWalker(f,b,{lookX:1,lookY:-1,sensitivity:1.8},.05);}
 assert.ok(b.yaw<a.yaw);assert.ok(b.pitch<a.pitch);assert.ok(b.pitch>=-1.44);
});
test('releasing sticks stops movement without drifting indefinitely',()=>{
 const a=createWalker(f);for(let i=0;i<10;i++)stepWalker(f,a,{forward:1},.016);for(let i=0;i<90;i++)stepWalker(f,a,{},.016);
 const x=a.x,z=a.z;for(let i=0;i<120;i++)stepWalker(f,a,{},.016);
 assert.equal(a.x,x);assert.equal(a.z,z);
});
