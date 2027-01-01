import test from 'node:test';
import assert from 'node:assert/strict';
import {createWideHalls} from '../wide-halls-core.js';
import {hallFixture,tubeLevel,ambientLevels} from '../halls-atmosphere-core.js';
import {hallArmMotion,detailedArmSamples} from '../halls-arm-motion.js';
import {createNaturalPadArm,solveNaturalPadArm} from '../natural-pad-arm.js';
import {createStableArm} from '../stable-arm-core.js';
import {readFileSync} from 'node:fs';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
test('both floors have localized, deterministic dim and unstable fixtures, no global blackout',()=>{
 const world=createWideHalls();
 for(const f of world.floors){
  const fixtures=f.fixtures.map((p,i)=>hallFixture(p,i,f.side,f.level));
  assert(fixtures.filter(p=>p.state==='steady').length>500);
  assert(fixtures.filter(p=>p.state==='unstable').length>=10);
  assert(fixtures.filter(p=>p.state==='dim').length>=20);
  assert.deepEqual(fixtures,f.fixtures.map((p,i)=>hallFixture(p,i,f.side,f.level)));
 }
});
test('unstable fixtures dim gently and reduced flicker setting holds a constant steady level',()=>{
 const fixture={state:'unstable',seed:.42,strength:.78};
 let last=tubeLevel(fixture,0),lowest=last,highest=last;
 for(let i=1;i<60*60;i++){
  const value=tubeLevel(fixture,i/60);
  assert(value>=fixture.strength*.42&&value<=fixture.strength);
  assert(Math.abs(value-last)<.024,'no fast flash');last=value;
  lowest=Math.min(lowest,value);highest=Math.max(highest,value);
  assert.equal(tubeLevel(fixture,i/60,false),fixture.strength);
 }
 assert(highest-lowest>.35);
});
test('room tone uses bounded levels, adjusts proximity and mutes when inactive',()=>{
 const near=ambientLevels({distance:1,light:1}),far=ambientLevels({distance:20,light:.25});
 assert(near.hum>far.hum);assert(near.buzz>far.buzz);
 assert(near.master<=.55);assert.equal(ambientLevels({active:false}).master,0);
 assert(Object.values(near).every(x=>x>=0&&x<=.55));
});
test('arm surface is muscular and continuous with correct endpoints and a tapered wrist',()=>{
 const a={x:.31,y:1.13,z:.06},b={x:.75,y:.63,z:-.15},c={x:.43,y:.56,z:-.79},s=detailedArmSamples(a,b,c);
 assert.equal(s.points.length,25);assert.equal(s.radii.length,25);assert.equal(s.flatten.length,25);
 assert.deepEqual(s.points[0],a);assert.deepEqual(s.points.at(-1),c);
 assert(Math.max(...s.radii.slice(0,9))>.165);assert(Math.max(...s.radii.slice(15))>.13);
 assert(s.radii.at(-1)<.075);
 for(let i=1;i<s.points.length;i++){assert(dist(s.points[i],s.points[i-1])<.15);assert(Math.abs(s.radii[i]-s.radii[i-1])<.034);}
});
test('push arcs visually flex without changing their endpoints or anchored target; free hand remains independent',()=>{
 for(const side of ['left','right']){
  const target={x:side==='left'?-.44:.44,y:.058,z:-.72};
  const start=hallArmMotion({side,target,phase:'down',progress:0,action:true});
  const end=hallArmMotion({side,target,phase:'down',progress:1,action:true});
  const mid=hallArmMotion({side,target,phase:'down',progress:.5,action:true});
  assert(dist(start.target,target)<1e-8);assert(dist(end.target,target)<1e-8);assert(dist(mid.target,target)>.1);
  assert(end.curl<start.curl&&end.normalWeight===1);
  for(let i=0;i<=10;i++){const anchored=hallArmMotion({side,target,phase:'plant',progress:i/10,anchor:{type:'floor'},action:true});assert.deepEqual(anchored.target,target);assert.equal(anchored.curl,0);}
  const sign=side==='left'?-1:1,shoulder={x:sign*.31,y:1.13,z:.06},ik=createStableArm({upper:.73,lower:.72}),state=createNaturalPadArm();
  const solved=solveNaturalPadArm(state,ik,{side,shoulder,target,anchor:true,dt:1/60});
  assert(dist(solved.wrist,target)<1e-7);assert(Math.abs(dist(solved.elbow,solved.shoulder)-.73)<1e-7);
 }
});
test('main map has opt-in ambience, flicker toggle and no dynamic pickup props or pickup controls',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),room=readFileSync(new URL('../joy-room.js',import.meta.url),'utf8');
 assert(html.includes('id="halls-sound"'));assert(html.includes('id="halls-flicker"'));assert(!html.includes('data-practice-hold="grab-'));
 assert(room.includes('escapeMode||backroomsMode?null:createSandbox()'));assert(!room.includes('levelSandboxes'));
});
