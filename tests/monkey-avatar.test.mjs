import test from 'node:test';
import assert from 'node:assert/strict';
import {fingerShape,armSamples,FINGER_LENGTHS} from '../monkey-avatar.js';
test('monkey fingers have distinct lengths and curl through three knuckles',()=>{
 assert.equal(new Set(FINGER_LENGTHS).size,4);
 for(const l of FINGER_LENGTHS){
  const open=fingerShape(l,0),closed=fingerShape(l,1);
  assert.equal(open.length,4);assert.equal(closed.length,4);
  assert.ok(closed[3].y<open[3].y);assert.ok(closed[3].z>open[3].z);
  const length=points=>points.slice(1).reduce((n,p,i)=>n+Math.hypot(p.x-points[i].x,p.y-points[i].y,p.z-points[i].z),0);
  assert.ok(Math.abs(length(open)-l)<1e-10);assert.ok(Math.abs(length(closed)-l)<1e-10);
 }
});
test('continuous arm retains shoulder and wrist and tapers without separated joints',()=>{
 for(const b of [{x:0,y:-.73,z:0},{x:.3,y:-.5,z:-.3}]){
  const a={x:0,y:0,z:0},c={x:0,y:-1.1,z:-.2},result=armSamples(a,b,c);
  assert.deepEqual(result.points[0],a);assert.ok(Math.hypot(result.points.at(-1).x-c.x,result.points.at(-1).y-c.y,result.points.at(-1).z-c.z)<1e-10);
  assert.equal(result.points.length,16);assert.equal(result.radii.length,16);assert.ok(result.radii[0]>result.radii.at(-1));assert.ok(result.radii.every(r=>r>0));
 }
});

test('planted fingers flatten without shortening the finger bones',()=>{
 for(const l of FINGER_LENGTHS){
  const p=fingerShape(l,.8,0,true);
  assert.ok(p.every(x=>Math.abs(x.y)<1e-10));assert.ok(Math.abs(p.at(-1).z+l)<1e-10);
 }
});
