import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandPose,updateHandPose,sampleHandPose,createWristDepth,wristDepth,fitTrackedWrist} from '../hand-pose-core.js';
import {visibleHandPoint} from '../tracking-core.js';
const coords=[[0,0],[-.03,-.015],[-.05,-.04],[-.06,-.07],[-.07,-.1],[-.04,-.09],[-.04,-.13],[-.04,-.17],[-.04,-.21],[0,-.10],[0,-.15],[0,-.19],[0,-.23],[.04,-.09],[.04,-.14],[.04,-.18],[.04,-.21],[.07,-.08],[.07,-.12],[.07,-.16],[.07,-.18]];
const image=(a=0,s=.4,tx=.5,ty=.5)=>coords.map(([x,y])=>({x:tx+s*(Math.cos(a)*x-Math.sin(a)*y),y:ty+s*(Math.sin(a)*x+Math.cos(a)*y),z:0}));
const world=(a=0)=>coords.map(([x,y],i)=>({x:.45*(Math.cos(a)*x-Math.sin(a)*y),y:.45*(Math.sin(a)*x+Math.cos(a)*y),z:i===8?-.014:0}));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
test('wrist origin remains exact and the rendered finger direction follows visible camera rotation',()=>{
 const s=createHandPose();
 assert.ok(updateHandPose(s,image(),world(),1,100));
 const base=sampleHandPose(s,100,false);
 assert.deepEqual(base[0],{x:0,y:0,z:0});
 assert.ok(base[12].y>0&&Math.abs(base[12].x)<.01);
 // Camera silhouette rotates 90 degrees while metric estimate remains stale.
 assert.ok(updateHandPose(s,image(Math.PI/2),world(),1,200));
 const turned=sampleHandPose(s,200,false);
 assert.ok(turned[12].x<-.14&&Math.abs(turned[12].y)<.08);
});
test('changing camera distance and position preserves calibrated hand scale',()=>{
 const s=createHandPose();updateHandPose(s,image(0,.4,.5,.5),world(),1,100);
 const first=sampleHandPose(s,100,false);
 updateHandPose(s,image(0,.2,.7,.4),world(),1,200);
 const second=sampleHandPose(s,200,false);
 for(let i=0;i<21;i++)assert.ok(dist(first[i],second[i])<.00001);
});
test('metric depth remains visible, while 2D-only fallback still bends fingers',()=>{
 const s=createHandPose();updateHandPose(s,image(),world(),1,100);
 assert.ok(sampleHandPose(s,100,false)[8].z<-.005);
 const curled=image();curled[8]={...curled[6],y:curled[6].y+.01,z:.01};
 updateHandPose(s,curled,null,1,200);
 const p=sampleHandPose(s,200,false);
 assert.ok(p[8].y<p[6].y&&p[8].z>0);
});
test('thumb and index contact remains visibly joined when circle is detected',()=>{
 const s=createHandPose(),l=image();l[4]={...l[8]};
 updateHandPose(s,l,world(),1,100,true);
 const p=sampleHandPose(s,130);
 assert.ok(dist(p[4],p[8])<.001);
});
test('faster prediction is bounded, stale or invalid packets cannot replace hand pose',()=>{
 const s=createHandPose();updateHandPose(s,image(),world(),1,100);
 updateHandPose(s,image(.6),world(.6),1,150);
 const raw=sampleHandPose(s,150,false),pred=sampleHandPose(s,220,true);
 for(let i=0;i<21;i++)assert.ok(dist(raw[i],pred[i])<=.01800001);
 assert.equal(updateHandPose(s,image(),world(),1,120),false);
 assert.equal(updateHandPose(s,[],null,1,200),false);
 assert.equal(sampleHandPose(s,900),null);
});
test('wrist depth adapts to true reach but not a simultaneous change in torso and palm scale',()=>{
 const s=createWristDepth();
 const initial=wristDepth(s,.07,.35,-1.0,-1.1,100);
 const receding=wristDepth(s,.035,.175,-1.0,-1.1,200);
 assert.ok(Math.abs(initial-receding)<.00001);
 const reaching=wristDepth(s,.09,.175,-1.3,-1.1,300);
 assert.ok(reaching<initial-.25);
});
test('wrist fit preserves more lateral motion without going outside viewport',()=>{
 const point={x:.63,y:-.25,z:-.60};
 const original=visibleHandPoint(point,1.3),fitted=fitTrackedWrist(point,1.3);
 assert.ok(fitted.x>original.x&&fitted.z<original.z);
 assert.deepEqual(visibleHandPoint(fitted,1.3),fitted);
});
test('clearly extended index has collinear rendered joints despite moderate depth jitter',()=>{
 const s=createHandPose(),w=world();w[6].z=.008;w[7].z=-.008;
 updateHandPose(s,image(),w,1,100);
 const p=sampleHandPose(s,100,false);const path=dist(p[5],p[6])+dist(p[6],p[7])+dist(p[7],p[8]);assert.ok(Math.abs(path-dist(p[5],p[8]))<1e-6);
});
