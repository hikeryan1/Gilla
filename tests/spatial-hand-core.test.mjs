import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSpatialBody,updateSpatialBody,createSpatialHand,observeSpatialHand,sampleSpatialHand,resetSpatialHand,palmProjection} from '../spatial-hand-core.js';
import {createNaturalHand,updateNaturalHand,sampleNaturalHand} from '../natural-hand-core.js';
import {createStableArm,solveStableArm,APE_ARM_LENGTHS} from '../stable-arm-core.js';
const v=(x=0,y=0,z=0)=>({x,y,z}),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),F=.92,A=4/3;
const palmShape=[[0,0,0],[-.024,-.009,0],[-.040,-.022,0],[-.052,-.040,0],[-.065,-.054,0],[-.038,-.063,0],[-.038,-.09,0],[-.038,-.113,0],[-.038,-.137,0],[0,-.075,0],[0,-.104,0],[0,-.13,0],[0,-.155,0],[.032,-.067,0],[.032,-.093,0],[.032,-.116,0],[.032,-.138,0],[.040,-.052,0],[.042,-.075,0],[.043,-.094,0],[.043,-.11,0]].map(x=>v(...x));
const project=(p,D)=>({x:.5+F*p.x/((D+p.z)*A),y:.5+F*p.y/(D+p.z),z:p.z*F/(D+p.z)/A,visibility:1,presence:1});
function bodyFor(b,D,upper,lower,t=100,shift=0){
 const w=Array(33).fill(null);
 w[11]=v(.19+shift,0,0);w[12]=v(-.19+shift,0,0);
 w[13]=v(w[11].x+upper.x,upper.y,upper.z);w[15]=v(w[13].x+lower.x,w[13].y+lower.y,w[13].z+lower.z);
 w[14]=v(w[12].x,.27,0);w[16]=v(w[12].x,.55,0);
 updateSpatialBody(b,w.map(q=>q?project(q,D):null),w,A,t);
 return w;
}
function handAt(w,D,world=palmShape){return world.map(p=>project(v(w.x+p.x,w.y+p.y,w.z+p.z),D));}
const obs=(s,b,D,w,t=100,shape=palmShape)=>observeSpatialHand(s,b,0,handAt(w[15],D,shape),shape,A,t);
const near=(a,b,e=.06)=>assert.ok(Math.abs(a-b)<e,`${a} vs ${b}`);
test('straight forward reach is close to fully extended, with correct 3D wrist and elbow direction',()=>{
 const b=createSpatialBody(),h=createSpatialHand(),D=2;
 const w=bodyFor(b,D,v(0,0,-.28),v(0,0,-.28));assert.ok(obs(h,b,D,w));
 const p=sampleSpatialHand(h,b,0,100);assert.equal(p.quality,'fused');assert.ok(p.delta.z<-1.07);near(p.delta.x,0,.06);near(p.delta.y,0,.03);
 const shoulder=v(-.3,-.35,.07),goal=v(shoulder.x+p.delta.x,shoulder.y+p.delta.y,shoulder.z+p.delta.z);
 const arm=solveStableArm(createStableArm(APE_ARM_LENGTHS),shoulder,goal,p.upper,.016,-1);
 near(dist(arm.elbow,shoulder),APE_ARM_LENGTHS.upper,1e-6);near(dist(arm.wrist,arm.elbow),APE_ARM_LENGTHS.lower,1e-6);assert.ok(dist(arm.wrist,shoulder)>1.05);
});
test('sideways, overhead, downward and cross-body reach keep observed direction',()=>{
 for(const dir of [v(.28,0,0),v(-.28,0,0),v(0,-.28,0),v(0,.28,0)]){
  const b=createSpatialBody(),h=createSpatialHand(),D=2.5;const w=bodyFor(b,D,dir,dir);obs(h,b,D,w);
  const q=sampleSpatialHand(h,b,0,100).delta;
  assert.ok(Math.hypot(q.x,q.y)>1.05);
  near(q.z,0,.065);
  assert.ok(q.x*(-dir.x)+q.y*(-dir.y)>.29);
 }
});
test('same arm pose at different camera distances and translated image remains comparable',()=>{
 const samples=[];
 for(const [D,shift] of [[1.3,0],[2.5,.15],[4.5,-.45],[6.1,.25]]){
  const b=createSpatialBody(),h=createSpatialHand();
  const w=bodyFor(b,D,v(.18,.10,-.17),v(.11,.12,-.23),100,shift);obs(h,b,D,w);
  samples.push(sampleSpatialHand(h,b,0,100).delta);
 }
 for(const s of samples.slice(1))assert.ok(dist(s,samples[0])<.10,JSON.stringify(samples));
});
test('a nearer palm changes depth when pose wrist is delayed',()=>{
 const b=createSpatialBody(),h=createSpatialHand(),D=2.5;
 const w=bodyFor(b,D,v(0,.18,-.12),v(0,.19,-.10));obs(h,b,D,w,100);
 const initial=h.delta.z,nearer=w.map(p=>p&&({...p}));nearer[15].z-=.22;
 for(const t of [140,180,220])obs(h,b,D,nearer,t);
 assert.ok(h.delta.z<initial-.19,`${h.delta.z} vs ${initial}`);
});
test('edge-on palm does not invent backwards reach when pose is reliable',()=>{
 const b=createSpatialBody(),h=createSpatialHand(),D=2;
 const w=bodyFor(b,D,v(.10,.23,-.10),v(.12,.23,-.10));obs(h,b,D,w);
 const z=h.delta.z;
 // rotate the palm near edge-on about a diagonal: projection falls below usable threshold
 const a=.99*Math.PI/2,axis=v(Math.SQRT1_2,Math.SQRT1_2,0);
 const edge=palmShape.map(p=>{const dot=p.x*axis.x+p.y*axis.y,c=Math.cos(a),si=Math.sin(a);return v(p.x*c+axis.x*dot*(1-c),p.y*c+axis.y*dot*(1-c),(-axis.y*p.x+axis.x*p.y)*si);});
 for(const t of [140,180,220]){bodyFor(b,D,v(.10,.23,-.10),v(.12,.23,-.10),t);obs(h,b,D,w,t,edge);}
 assert.ok(Math.abs(h.delta.z-z)<.13,`${h.delta.z} vs ${z}`);
});
test('brief occlusion holds identity and fades into the independent body wrist; stale data never keeps moving',()=>{
 const b=createSpatialBody(),h=createSpatialHand(),D=2;
 const w=bodyFor(b,D,v(0,.20,-.10),v(0,.20,-.12));obs(h,b,D,w);
 const before=sampleSpatialHand(h,b,0,100).delta;
 const missed=sampleSpatialHand(h,b,0,150,1.13,1,false);
 near(dist(before,missed.delta),0,.03);
 bodyFor(b,D,v(.18,.15,-.09),v(.17,.15,-.10),320);
 const fallback=sampleSpatialHand(h,b,0,360,1.13,1,false);assert.equal(fallback.quality,'body');assert.ok(fallback.delta.x<-.4);
 assert.equal(sampleSpatialHand(h,b,0,850,1.13,1,false),null);
 resetSpatialHand(h,true);assert.ok(h.palmLength>0);assert.equal(h.delta,null);
});
test('fingers retain calibrated lengths even if metric tracking disappears or scale changes',()=>{
 const s=createNaturalHand(),D=2,w=v(.19,0,-.2);
 const im=handAt(w,D,palmShape);updateNaturalHand(s,im,palmShape,A,100);
 const first=sampleNaturalHand(s,100),parents=[-1,0,1,2,3,0,5,6,7,0,9,10,11,0,13,14,15,0,17,18,19];
 const next=handAt(w,4,palmShape);next[8].z=1;updateNaturalHand(s,next,null,A,140);
 const actual=sampleNaturalHand(s,140);
 for(let i=1;i<21;i++)near(dist(first[i],first[parents[i]]),dist(actual[i],actual[parents[i]]),1e-7);
});
test('unreliable or absent camera frame cannot produce a fake spatial sample',()=>{
 const b=createSpatialBody(),h=createSpatialHand(),im=handAt(v(.19,0,0),2);
 assert.equal(observeSpatialHand(h,b,0,im,palmShape,A,100),false);
 assert.equal(sampleSpatialHand(h,b,0,100),null);
 assert.equal(palmProjection(null,null,A),null);
});
test('raw wrist anchors preserve anatomical hand identity when hands cross at distance',async()=>{
 const {matchSpatialHands}=await import('../spatial-hand-core.js');
 const b=createSpatialBody(),D=5;
 const w=bodyFor(b,D,v(-.23,.10,0),v(-.19,.13,0));
 // Right wrist is physically on the opposite side of the torso.
 w[14]=v(.04,.10,0);w[16]=v(.23,.23,0);
 updateSpatialBody(b,w.map(q=>q?project(q,D):null),w,A,140);
 const left=handAt(w[15],D),right=handAt(w[16],D);
 assert.deepEqual(matchSpatialHands(b,[right,left],140,A),[left,right]);
 assert.deepEqual(matchSpatialHands(b,[left],140,A),[left,null]);
 assert.equal(matchSpatialHands(b,[right,left],400,A),null);
 // If both wrists are at the same projected point, don't guess.
 w[16]={...w[15]};updateSpatialBody(b,w.map(q=>q?project(q,D):null),w,A,180);
 assert.equal(matchSpatialHands(b,[left,left],180,A),null);
});
