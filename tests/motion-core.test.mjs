import test from 'node:test';
import assert from 'node:assert/strict';
import {meshHeadSignal,faceHeadSignal,poseHeadSignal,headSignal,createHeadControl,updateHeadControl,calibrateHead,headCalibrationStatus,getHeadControl,createRowGesture,updateRowGesture,rowSpeed,cancelRowGesture} from '../motion-core.js';
const p=(x,y)=>({x,y,visibility:1});
const eyes=[p(.42,.36),p(.58,.36)],nose=p(.50,.44);
const n=faceHeadSignal([...eyes,nose],1);
function h(s,source,signal,t){updateHeadControl(s,source,signal,t,t);}
test('head direction follows mirrored camera signs and small neutral motion is ignored',()=>{
 const s=createHeadControl();h(s,'face',n,100);
 assert.equal(getHeadControl(s,100).yaw,0);
 h(s,'face',{...n,yaw:n.yaw+.012},160);assert.equal(getHeadControl(s,160).yaw,0);
 for(let i=0;i<4;i++)h(s,'face',faceHeadSignal([...eyes,p(.45,.44)],1),220+i*60);
 assert.ok(getHeadControl(s,400).yaw<-.15);
 for(let i=0;i<4;i++)h(s,'face',faceHeadSignal([...eyes,p(.55,.44)],1),460+i*60);
 assert.ok(getHeadControl(s,640).yaw>.15);
});
test('head yaw bounded, neutral stops, missing face switches safely to calibrated pose',()=>{
 const s=createHeadControl();h(s,'face',n,100);h(s,'pose',{yaw:.12,pitch:.46},100);
 for(let t=160;t<400;t+=60)h(s,'face',{yaw:.88,pitch:1.2},t);
 const r=getHeadControl(s,340,1.6);
 assert.ok(r.yaw<=.65&&r.yaw>.5);assert.ok(Math.abs(r.pitch)<=.28);
 h(s,'face',null,400);h(s,'pose',{yaw:.12,pitch:.46},400);
 assert.deepEqual(getHeadControl(s,400),{yaw:0,pitch:0,source:'pose'});
 assert.deepEqual(getHeadControl(s,1000),{yaw:0,pitch:0,source:null});
});
test('head calibration, tilt and camera translation',()=>{
 const s=createHeadControl();h(s,'face',n,100);
 for(let t=160;t<=400;t+=60)h(s,'face',{yaw:.25,pitch:.3},t);
 assert.ok(getHeadControl(s,400).pitch>0);assert.equal(calibrateHead(s,400),1);
 assert.equal(getHeadControl(s,400).yaw,0);
 const shifted=[...eyes,nose].map(q=>p(q.x*.8+.1,q.y*.8+.12));
 const sig=faceHeadSignal(shifted,1);assert.ok(Math.abs(sig.yaw-n.yaw)<1e-10);assert.ok(Math.abs(sig.pitch-n.pitch)<1e-10);
 const a=Math.PI/8,c=p(.5,.36),rot=q=>p(c.x+(q.x-c.x)*Math.cos(a)-(q.y-c.y)*Math.sin(a),c.y+(q.x-c.x)*Math.sin(a)+(q.y-c.y)*Math.cos(a));
 const roll=headSignal(eyes.map(rot),rot(nose),1);assert.ok(Math.abs(roll.yaw-n.yaw)<1e-10);
});
test('pose head signal uses only reliable eyes and nose',()=>{
 const points=Array(33).fill(null);points[2]=eyes[0];points[5]=eyes[1];points[0]=nose;
 assert.ok(poseHeadSignal(points,1));points[5]={...points[5],visibility:.1};assert.equal(poseHeadSignal(points,1),null);
});
test('dense head matrix left/right and tilt; neutral translation ignored',()=>{
 const landmarks=Array.from({length:478},()=>p(.5,.5));
 const a=.20,c=Math.cos(a),q=Math.sin(a);
 const m={data:[c,0,q,0,0,1,0,0,-q,0,c,-45,0,0,0,1]};
 const signal=meshHeadSignal(landmarks,1,m);
 assert.ok(Math.abs(signal.yaw-a)<1e-8);
 const cm={data:[c,0,-q,0,0,1,0,0,q,0,c,0,0,0,-45,1]};
 assert.ok(Math.abs(meshHeadSignal(landmarks,1,cm).yaw-a)<1e-8);
 const s=createHeadControl();h(s,'mesh',{yaw:0,pitch:0},100);h(s,'pose',n,100);
 for(let t=160;t<=340;t+=60)h(s,'mesh',signal,t);
 const look=getHeadControl(s,340);assert.equal(look.source,'mesh');assert.ok(look.yaw>.2&&look.yaw<.65);
 h(s,'mesh',null,400);h(s,'pose',n,400);assert.equal(getHeadControl(s,400).yaw,0);
});
test('dense head fallback uses depth across multiple facial anchors',()=>{
 const points=Array.from({length:478},()=>({x:.5,y:.5,z:0}));
 for(const [i,j] of [[234,454],[33,263],[127,356],[132,361]]){points[i]={x:.3,y:.5,z:-.04};points[j]={x:.7,y:.5,z:.04};}
 points[10]={x:.5,y:.25,z:0};points[152]={x:.5,y:.75,z:0};
 assert.ok(meshHeadSignal(points,1).yaw>.1);
});
const pair=(width,y)=>[{x:-width/2,y},{x:width/2,y}];
const sample=(s,p,t,source='pose')=>updateRowGesture(s,source,p,t,t);
function stroke(s,t=100){
 sample(s,pair(.48,-.23),t);sample(s,pair(.5,.02),t+100);
 sample(s,pair(.53,.28),t+210);const early=sample(s,pair(.8,.23),t+310);
 const finish=sample(s,pair(1.13,.04),t+400);return early&&!finish;
}
test('video-style lift, outward sweep and drop walks exactly once',()=>{
 const s=createRowGesture();assert.equal(stroke(s),true);
 assert.equal(s.count,1);assert.ok(rowSpeed(s,500)>3.35);
 sample(s,pair(1.2,-.28),600);assert.equal(s.count,1);
 assert.equal(rowSpeed(s,1200),0);
});
test('repeated rowing strokes rearm and move again',()=>{
 const s=createRowGesture();stroke(s);sample(s,pair(.55,-.24),800);
 assert.equal(stroke(s,900),true);assert.equal(s.count,2);
});
test('no upward prep, downward-only, single arm and clap do not walk',()=>{
 const s=createRowGesture();
 sample(s,pair(.48,.3),100);sample(s,pair(1.14,-.2),300);assert.equal(s.count,0);
 cancelRowGesture(s);sample(s,pair(.48,-.23),1000);sample(s,pair(.48,.25),1150);sample(s,pair(.48,-.2),1300);assert.equal(s.count,0);
 cancelRowGesture(s);sample(s,pair(.48,-.23),1500);sample(s,[{x:-.26,y:.2},{x:.26,y:-.23}],1600);sample(s,[{x:-.6,y:0},{x:.26,y:-.23}],1700);assert.equal(s.count,0);
 cancelRowGesture(s);sample(s,pair(.48,-.23),2000);sample(s,pair(.5,.2),2100);sample(s,pair(.03,.2),2200);sample(s,pair(1.15,-.1),2350);assert.equal(s.count,0);
});
test('holding, missing hand, stale result and source switch cancel gesture',()=>{
 const s=createRowGesture();sample(s,pair(.48,-.2),100);sample(s,pair(.5,.25),220);
 const held=pair(1.15,-.1);held[0].held=true;
 assert.equal(sample(s,held,320),false);
 sample(s,pair(.48,-.2),400);sample(s,pair(.5,.25),500);
 assert.equal(sample(s,[null,held[1]],600),false);
 assert.equal(updateRowGesture(s,'pose',pair(1.15,-.1),700,1300),false);
 sample(s,pair(.48,-.2),1400);sample(s,pair(.5,.25),1500);
 assert.equal(sample(s,pair(1.15,-.1),1600,'hands'),false);
});

test('automatic head calibration waits for a stable forward-facing window',()=>{
 const s=createHeadControl(true);
 for(let t=100;t<=700;t+=100)h(s,'mesh',{yaw:.38,pitch:.02},t);
 assert.equal(headCalibrationStatus(s,700),'centering');
 assert.equal(getHeadControl(s,700).source,null);
 for(let t=800;t<=1300;t+=100)h(s,'mesh',{yaw:.04+(t%200===0?.005:0),pitch:.03},t);
 assert.equal(headCalibrationStatus(s,1300),'centering');
 h(s,'mesh',{yaw:.04,pitch:.03},1400);
 assert.equal(headCalibrationStatus(s,1400),'ready');
 assert.equal(getHeadControl(s,1400).yaw,0);
});
test('automatic calibration rejects unstable observations and missing frames',()=>{
 const s=createHeadControl(true);
 for(let t=100;t<=1000;t+=100)h(s,'mesh',{yaw:t%200===0?.1:-.1,pitch:0},t);
 assert.equal(getHeadControl(s,1000).source,null);
 h(s,'mesh',null,1100);
 for(let t=1200;t<=1700;t+=100)h(s,'mesh',{yaw:.02,pitch:0},t);
 assert.equal(getHeadControl(s,1700).source,null);
 h(s,'mesh',{yaw:.02,pitch:0},1800);
 assert.equal(headCalibrationStatus(s,1800),'ready');
});
test('automatic calibration preserves neutral through turns and loss',()=>{
 const s=createHeadControl(true);
 for(let t=100;t<=700;t+=100)h(s,'mesh',{yaw:0,pitch:0},t);
 for(let t=800;t<=5000;t+=100)h(s,'mesh',{yaw:.24,pitch:.01},t);
 assert.ok(getHeadControl(s,5000).yaw>.2);
 h(s,'mesh',null,5100);
 assert.equal(headCalibrationStatus(s,5100),'reacquiring');
 assert.equal(getHeadControl(s,5100).yaw,0);
 h(s,'mesh',{yaw:.24,pitch:.01},5300);
 assert.ok(getHeadControl(s,5300).yaw>.2);
 for(let t=5400;t<=5900;t+=100)h(s,'mesh',{yaw:0,pitch:0},t);
 assert.equal(getHeadControl(s,5900).yaw,0);
});
test('new tracker waits rather than calibrating during an already tracked turn',()=>{
 const s=createHeadControl(true);
 for(let t=100;t<=700;t+=100)h(s,'pose',{yaw:0,pitch:.5},t);
 for(let t=800;t<=1500;t+=100){h(s,'pose',{yaw:.18,pitch:.5},t);h(s,'mesh',{yaw:.2,pitch:0},t);}
 assert.equal(getHeadControl(s,1500).source,'pose');
 for(let t=1600;t<=2400;t+=100){h(s,'pose',{yaw:0,pitch:.5},t);h(s,'mesh',{yaw:.01,pitch:0},t);}
 assert.equal(getHeadControl(s,2400).source,'mesh');
});
test('manual recalibration remains available even before automatic completion',()=>{
 const s=createHeadControl(true);h(s,'mesh',{yaw:.3,pitch:.08},100);
 assert.equal(calibrateHead(s,100),1);
 assert.equal(headCalibrationStatus(s,100),'ready');assert.equal(getHeadControl(s,100).yaw,0);
});

test('a compact rowing sweep responds early and carries more distance',()=>{
 const s=createRowGesture();
 sample(s,pair(.45,-.10),100);sample(s,pair(.48,.02),140);
 sample(s,pair(.50,.13),185);
 assert.equal(sample(s,pair(.66,.078),230),true);
 assert.ok(rowSpeed(s,230)>=3.35);
 for(let t=300;t<=900;t+=100)sample(s,pair(.75,-.14),t);
 assert.ok(rowSpeed(s,900)>2.5);assert.equal(rowSpeed(s,1200),0);
});
test('completed stroke tolerates brief missing wrists but stops after loss or holding',()=>{
 const s=createRowGesture();stroke(s);
 sample(s,[null,null],560);assert.ok(rowSpeed(s,570)>0);
 assert.equal(rowSpeed(s,950),0);
 cancelRowGesture(s);stroke(s,1000);
 sample(s,[{...pair(.5,0)[0],held:true},pair(.5,0)[1]],1500);
 assert.equal(rowSpeed(s,1500),0);
});
