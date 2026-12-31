import test from 'node:test';
import assert from 'node:assert/strict';
import {hsv,hueDistance,sampleMarker,compatible,makeTracker,updateTrack,relativeDepth,mappedTriggers} from '../joy-motion-core.js';
const w=160,h=120,blue=[25,145,240],red=[255,45,38];
function img(){const a=new Uint8ClampedArray(w*h*4);for(let i=0;i<a.length;i+=4){a[i]=50;a[i+1]=51;a[i+2]=50;a[i+3]=255;}return a;}
function rect(a,x,y,bw,bh,color){for(let j=y;j<y+bh;j++)for(let i=x;i<x+bw;i++)a.set([...color,255],(j*w+i)*4);return a;}
function sample(a,x,y){return sampleMarker(a,w,h,x,y);}
function near(a,b,t=.025){assert.ok(Math.abs(a-b)<t,`${a} != ${b}`)}
test('circular hue handles the red wrap',()=>{near(hueDistance(.98,.02),.04,.0001);near(hsv(255,0,0).h,0);});
test('color sampling rejects neutral background and tiny sample',()=>{const a=img();assert.equal(sample(a,10,10),null);rect(a,9,9,2,2,red);assert.equal(sample(a,10,10),null);});
test('samples distinguish red and blue and reject nearly identical colors',()=>{const a=img();rect(a,10,10,12,12,blue);rect(a,110,20,12,12,red);const l=sample(a,15,15),r=sample(a,115,25);assert.ok(l&&r&&compatible(l,r));assert.equal(compatible(l,l),false);});
test('independent marker centroids track horizontally crossed hands without swapping',()=>{const a=img();rect(a,10,10,12,12,blue);rect(a,110,20,12,12,red);const l=sample(a,15,15),r=sample(a,115,25),detect=makeTracker(w,h);
 let initial=detect(a,{left:l,right:r});near(initial.left.x,16/w);near(initial.right.x,116/w);
 const crossed=img();rect(crossed,87,45,12,12,blue);rect(crossed,46,60,12,12,red);
 // use incremental frames as the hands move through the center
 const mid=img();rect(mid,51,22,12,12,blue);rect(mid,78,42,12,12,red);const m=detect(mid,{left:l,right:r},initial);
 const next=detect(crossed,{left:l,right:r},m);near(next.left.x,93/w);near(next.right.x,52/w);assert.ok(next.left.x>next.right.x);
});
test('calibrated marker wins over a distant similarly colored object',()=>{const a=img();rect(a,24,22,12,12,blue);rect(a,101,65,32,32,blue);const m=sample(a,29,27);const res=makeTracker(w,h)(a,{left:m});near(res.left.x,30/w);});
test('lost marker is not replaced by neutral or other colored pixels',()=>{const a=img();rect(a,20,25,12,12,blue);const l=sample(a,25,30);const next=img();rect(next,20,25,12,12,red);assert.equal(makeTracker(w,h)(next,{left:l}).left,null);});
test('small specks and full-screen background do not count as hands',()=>{const a=img();rect(a,20,25,12,12,blue);const l=sample(a,25,30),detect=makeTracker(w,h);assert.equal(detect(rect(img(),20,25,2,2,blue),{left:l}).left,null);assert.equal(detect(rect(img(),0,0,w,h,blue),{left:l}).left,null);});
test('fast movements follow promptly and loss zeroes speed immediately',()=>{const a={x:.2,y:.3,area:.01};let t=updateTrack(null,a,0);t=updateTrack(t,{...a,x:.4},33);assert.ok(t.x>.32);assert.ok(t.speed>0);t=updateTrack(t,null,66);assert.equal(t.visible,false);assert.equal(t.speed,0);t=updateTrack(t,{...a,x:.8},99);assert.equal(t.x,.8);assert.equal(t.speed,0);});
test('relative size estimates distance monotonically and clamps outliers',()=>{assert.equal(relativeDepth(.01,.01),1);assert.ok(relativeDepth(.025,.01)<1);assert.ok(relativeDepth(.002,.01)>1);assert.equal(relativeDepth(.00001,.01),1.8);});
test('combined gamepad mappings remain independent and disconnect clears held state',()=>{const devices=[{key:'0|pair',buttons:Array.from({length:8},(_,i)=>({pressed:i===6,value:i===6?1:0}))}];const m={left:{key:'0|pair',button:6},right:{key:'0|pair',button:7}};let a=mappedTriggers(devices,m);assert.equal(a.left,true);assert.equal(a.right,false);assert.equal(a.available.right,true);a=mappedTriggers([],m);assert.equal(a.left,false);assert.equal(a.available.left,false);});

import {cameraConstraints,oppositeFacing,projectedX} from '../joy-motion-core.js';
test('front default is flexible but rear selection requests the rear camera specifically',()=>{
 assert.deepEqual(cameraConstraints('user').video.facingMode,{ideal:'user'});
 assert.deepEqual(cameraConstraints('environment').video.facingMode,{exact:'environment'});
 assert.equal(cameraConstraints('environment').audio,false);
 assert.equal(oppositeFacing(oppositeFacing('user')),'user');
});
test('front projection mirrors camera coordinates while rear projection does not',()=>{
 near(projectedX(.2,'user'),.8,.0001);
 near(projectedX(.2,'environment'),.2,.0001);
});
