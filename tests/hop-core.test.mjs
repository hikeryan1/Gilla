import test from 'node:test';
import assert from 'node:assert/strict';
import {createHop,updateHop,stepHop,manualHop,resetHop} from '../hop-core.js';
const sample=(x=0,y=.2,z=0)=>({x,y,z,space:'spatial',quality:'fused'});
const update=(s,t,a,b=null,source='hand',opt={})=>updateHop(s,source,[a,b],t,t,opt);
const land=(s,now,yaw=0,hz=120)=>{let x=0,z=0,top=0;for(let i=0;i<hz*.75;i++){const p=stepHop(s,now+i*1000/hz,1/hz,yaw);x+=p.x;z+=p.z;top=Math.max(top,p.height);}return {x,z,top};};
test('a backward stroke triggers immediately at high, middle, or low reach',()=>{
 for(const height of [-.9,0,.9]){const s=createHop();update(s,100,sample(0,height,0));update(s,133,sample(0,height,.055));const p=stepHop(s,134,1/60,0);assert.ok(p.z<0&&p.height>0);assert.equal(s.count,1);}
});
test('downward stroke alone creates a forward virtual arc',()=>{const s=createHop();update(s,100,sample(0,.72,0));update(s,133,sample(0,.64,0));const p=stepHop(s,134,1/60,0);assert.ok(p.z<0&&p.height>0);});
test('right hand works independently',()=>{const s=createHop();update(s,100,null,sample());update(s,133,null,sample(0,0,.09));assert.ok(stepHop(s,134,1/60,0).z<0);});
test('simultaneous hands launch once and increase effort',()=>{const s=createHop();update(s,100,sample(-.4),sample(.4));update(s,133,sample(-.4,.2,.06),sample(.4,.2,.06));stepHop(s,134,1/60,0);assert.equal(s.count,1);assert.equal(s.launchHands,3);});
test('strong strokes travel farther than gentle ones and land',()=>{function run(d){const s=createHop();update(s,100,sample());update(s,133,sample(0,.2,d));const p=land(s,134);assert.equal(s.height,0);assert.equal(s.speed,0);return p;}const soft=run(.03),hard=run(.095);assert.ok(-hard.z>-soft.z*1.5);assert.ok(hard.top>soft.top);assert.ok(hard.top<.3);});
test('sideways clap, return motion and stationary jitter never launch',()=>{const s=createHop();for(let i=0;i<15;i++)update(s,100+i*33,sample(-.5+i*.03,.2+(i%2)*.002,-i*.02),sample(.5-i*.03,.2,0));stepHop(s,600,1/60,0);assert.equal(s.count,0);});
test('held still after push does not make additional hops',()=>{const s=createHop();update(s,100,sample());update(s,133,sample(0,.2,.08));for(let t=134;t<1000;t+=25){update(s,t,sample(0,.2,.08));stepHop(s,t,.025,0);}assert.equal(s.count,1);assert.equal(s.speed,0);});
test('fresh recovery permits next stroke',()=>{const s=createHop();update(s,100,sample());update(s,133,sample(0,.2,.08));land(s,134);update(s,950,sample());update(s,983,sample(0,.2,.08));stepHop(s,984,.016,0);assert.equal(s.count,2);});
test('pose fallback starts without finger detection',()=>{const s=createHop();update(s,100,sample(),null,'pose');update(s,150,sample(0,.2,.06),null,'pose');assert.ok(stepHop(s,151,.016,0).z<0);});
test('source switch cannot produce fake enormous stroke',()=>{const s=createHop();update(s,100,sample());update(s,250,sample(0,.2,.45),null,'pose');stepHop(s,251,.016,0);assert.equal(s.count,0);});
test('reserved steering hand cannot launch',()=>{const s=createHop();update(s,100,sample());update(s,133,sample(0,.2,.08),null,'hand',{steer:0});stepHop(s,134,.016,0);assert.equal(s.count,0);});
test('launch follows camera yaw, not wrist position',()=>{const s=createHop();manualHop(s,100,.65);const p=land(s,100,Math.PI/2);assert.ok(p.x<-.5);assert.ok(Math.abs(p.z)<1e-8);});
test('60 and 120Hz integrate the same arc',()=>{function run(hz){const s=createHop();manualHop(s,100,.65);return land(s,100,0,hz);}assert.ok(Math.abs(run(60).z-run(120).z)<.001);});
test('stale tracking cancels pending motion and reset clears arc',()=>{const s=createHop();manualHop(s,100);stepHop(s,100,.016,0);const p=stepHop(s,500,.016,0);assert.equal(p.z,0);resetHop(s);assert.equal(s.height,0);assert.equal(s.pending,null);});
