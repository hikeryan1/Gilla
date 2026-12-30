import test from 'node:test';
import assert from 'node:assert/strict';
import {fullBodyPoints,torsoLean} from '../full-body-core.js';
const p=(x,y,z=0)=>({x,y,z,visibility:1,presence:1});
test('full body uses all detected joints and preserves a knee lift',()=>{
 const a=Array(33).fill(null);
 a[11]=p(.35,.3);a[12]=p(.65,.3);a[23]=p(.4,.55);a[24]=p(.6,.55);
 a[25]=p(.4,.68);a[26]=p(.6,.80);a[27]=p(.4,.84);a[28]=p(.6,.94);
 const pts=fullBodyPoints(a,[],1);assert.equal(pts.length,33);assert.ok(pts[25].y>pts[26].y);assert.equal(pts[15],null);assert.equal(torsoLean(pts).x,0);
});
test('3d world landmarks preserve forward reach',()=>{
 const a=Array(33).fill(null),w=Array(33).fill(null);
 a[11]=p(.35,.3);a[12]=p(.65,.3);a[15]=p(.35,.33);w[11]=p(-.2,0);w[12]=p(.2,0);w[15]=p(-.2,0,-.5);
 assert.ok(fullBodyPoints(a,w,1)[15].z<-.4);
});
