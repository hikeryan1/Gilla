import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLegWalk,updateLegWalk,legWalkSpeed,consumeLegDistance,legWalkLabel,visibleLegJoints,resetLegWalk} from '../leg-core.js';
function body({left=0,right=0,bob=0,arm=0,scale=1,shift=0,hip=0}={}){
 const p=Array.from({length:33},()=>({x:.5,y:.4,z:0,visibility:.95,presence:.95}));
 // In-place steps: knee rises, ankle rises further; planted leg stays still.
 const v=(x,y)=>({x:.5+(x-.5)*scale+shift,y:.5+(y-.5)*scale+bob,z:0,visibility:.95,presence:.95});
 p[23]=v(.44,.46+hip);p[24]=v(.56,.46+hip);p[25]=v(.44,.66-left*.55);p[26]=v(.56,.66-right*.55);
 p[27]=v(.44,.87-left);p[28]=v(.56,.87-right);
 p[13]=v(.22,.35-arm);p[14]=v(.78,.35+arm);p[15]=v(.1,.3-arm);p[16]=v(.9,.3+arm);
 return p;
}
const update=(s,p,t)=>updateLegWalk(s,p,t,t,4/3);
function calibrated(){
 const s=createLegWalk();for(let t=0;t<=300;t+=50)update(s,body(),t);
 assert.equal(s.ready,true);return s;
}
test('calibration needs visible lower body and balanced feet',()=>{
 const s=createLegWalk();
 for(let t=0;t<500;t+=50)update(s,body({left:.09}),t);
 assert.equal(s.ready,false);assert.equal(s.count,0);
 const cropped=body();cropped[25].y=1.03;assert.equal(visibleLegJoints(cropped),3);update(s,cropped,510);
 assert.equal(legWalkSpeed(s,510),0);
});
test('hands and arms never create walking',()=>{
 const s=calibrated();
 for(let t=350;t<1500;t+=50)update(s,body({arm:Math.sin(t/50)*.27}),t);
 assert.equal(s.count,0);assert.equal(legWalkSpeed(s,1499),0);
});
test('marginal lift needs two samples, held leg does not sustain movement',()=>{
 const s=calibrated();
 assert.equal(update(s,body({left:.026}),350),false);
 assert.equal(update(s,body({left:.029}),400),true);assert.equal(s.count,1);
 assert.ok(legWalkSpeed(s,410)>0);
 for(let t=450;t<1400;t+=50)update(s,body({left:.065}),t);
 assert.equal(s.count,1);assert.equal(legWalkSpeed(s,1400),0);
});
test('alternating legs create distinct walking steps',()=>{
 const s=calibrated();
 for(const [t,left,right] of [[350,.05,0],[400,.055,0],[450,0,0],[500,0,.05],[550,0,.055],[650,0,0],[700,.05,0],[750,.055,0]])update(s,body({left,right}),t);
 assert.equal(s.count,3);assert.ok(legWalkSpeed(s,800)>0);
});
test('same leg repeated too quickly cannot drive an alternating gait',()=>{
 const s=calibrated();
 for(const [t,left] of [[350,.05],[400,.06],[450,0],[600,.05],[650,.06],[700,0]])update(s,body({left}),t);
 assert.equal(s.count,1);
});
test('equal leg lift, torso bob, camera translation and modest scale changes do not walk',()=>{
 const s=calibrated();
 for(let t=350;t<1500;t+=50){
  const f=Math.sin(t*.01);update(s,body({left:.04*Math.abs(f),right:.04*Math.abs(f),bob:.025*f,shift:.04*f,scale:1+.08*f,hip:.01*f}),t);
 }
 assert.equal(s.count,0);
});
test('low confidence or cropped knee immediately stops movement and requires calibration',()=>{
 const s=calibrated();update(s,body({left:.05}),350);update(s,body({left:.06}),400);
 assert.ok(legWalkSpeed(s,410)>0);
 const p=body({left:.06});p[25].visibility=.25;update(s,p,450);
 assert.equal(s.ready,false);assert.equal(legWalkSpeed(s,450),0);
 assert.equal(s.count,1);assert.match(legWalkLabel(s,450),/Show hips/);
});
test('stale/out-of-order pose and missing pose stream cannot keep walking',()=>{
 const s=calibrated();update(s,body({left:.05}),350);update(s,body({left:.06}),400);
 assert.ok(legWalkSpeed(s,410)>0);
 assert.equal(update(s,body({right:.1}),390),false);assert.equal(s.count,1);
 assert.equal(legWalkSpeed(s,800),0);
 assert.equal(updateLegWalk(s,body({right:.1}),500,1000),false);
 resetLegWalk(s);assert.equal(s.count,1);assert.equal(s.ready,false);
});

test('feet and ankles outside capture do not prevent walking',()=>{
 const s=createLegWalk();
 const cropped=(left=0,right=0)=>{const p=body({left,right});for(const i of [27,28,29,30,31,32])p[i]={x:.5,y:1.4,z:0,visibility:0};return p;};
 for(let t=0;t<=300;t+=50)update(s,cropped(),t);
 assert.equal(s.ready,true);assert.equal(visibleLegJoints(cropped()),4);
 update(s,cropped(.05),350);update(s,cropped(.06),400);update(s,cropped(),450);update(s,cropped(0,.05),500);update(s,cropped(0,.06),550);
 assert.equal(s.count,2);
});

test('clear knee onset starts on the first high-confidence frame',()=>{
 const s=calibrated();
 assert.equal(update(s,body({left:.06}),325),true);assert.ok(legWalkSpeed(s,325)>0);
 assert.equal(update(s,body({left:.06}),350),false);
});
test('small distant subject still calibrates and walks with hips and knees alone',()=>{
 const s=createLegWalk();
 for(let t=0;t<=300;t+=50)update(s,body({scale:.22}),t);
 assert.equal(s.ready,true);
 assert.equal(update(s,body({scale:.22,left:.06}),325),true);
 assert.equal(s.count,1);
});
test('one marginal or low-confidence observation never moves alone',()=>{
 const s=calibrated(),p=body({left:.06});
 for(const i of [23,24,25,26])p[i].visibility=.55;
 assert.equal(update(s,p,325),false);assert.equal(legWalkSpeed(s,325),0);
 update(s,body(),350);assert.equal(s.count,0);
});

test('a single high knee lift earns bounded distance without walking on hold or descent',()=>{
 const s=calibrated();let travel=0;
 const tick=(t,l)=>{update(s,body({left:l}),t);for(let i=0;i<3;i++)travel+=consumeLegDistance(s,t+i*16,1/60);};
 tick(350,.04);tick(400,.06);tick(450,.08);
 const atPeak=travel;
 for(let t=500;t<=1000;t+=50)tick(t,.08);
 assert.ok(travel<=.72);assert.ok(travel-atPeak<.32);
 const held=travel;for(let t=1050;t<1300;t+=50)tick(t,.08*(1300-t)/250);
 assert.ok(Math.abs(travel-held)<.001);assert.equal(s.count,1);
});
test('smaller actual knee excursion moves less than a larger one',()=>{
 function measured(lift){
  const s=calibrated();let dist=0;update(s,body({left:lift}),350);update(s,body({left:lift}),385);
  for(let t=385;t<520;t+=1000/60)dist+=consumeLegDistance(s,t,1/60);
  return dist;
 }
 const small=measured(.033),large=measured(.11);
 assert.ok(small>0);assert.ok(large>small*1.5);assert.ok(large<=.72);
});
test('movement budget is discarded when knees return to neutral or tracking disappears',()=>{
 const s=calibrated();update(s,body({left:.08}),325);assert.ok(s.pending>0);
 update(s,body(),350);assert.equal(consumeLegDistance(s,350,1/60),0);
 update(s,body({right:.08}),495);assert.ok(s.pending>0);
 const invalid=body();invalid[24].visibility=0;update(s,invalid,535);
 assert.equal(consumeLegDistance(s,535,1/60),0);
});
test('walking distance slider scales actual movement without adding extra step events',()=>{
 const a=calibrated(),b=calibrated();for(const s of [a,b])update(s,body({left:.07}),325);
 const normal=consumeLegDistance(a,325,1/60,1),long=consumeLegDistance(b,325,1/60,2);
 assert.ok(normal>0);assert.ok(Math.abs(long-normal*2)<1e-8);assert.equal(a.count,b.count);
});
