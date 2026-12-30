import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLegDrive,updateLegDrive,consumeLegDrive,resetLegDrive} from '../leg-drive-core.js';
function pose(l=0,r=0,scale=1,bob=0){
 const p=Array.from({length:33},()=>({x:.5,y:.4,z:0,visibility:1,presence:1}));
 const v=(x,y)=>({x:.5+(x-.5)*scale,y:.5+(y-.5)*scale+bob,z:0,visibility:.95,presence:.95});
 p[23]=v(.44,.46);p[24]=v(.56,.46);p[25]=v(.44,.66-l*.55);p[26]=v(.56,.66-r*.55);
 for(let i=27;i<33;i++)p[i]={x:.5,y:1.2,z:0,visibility:0};
 return p;
}
const up=(s,l,r,t,scale=1)=>updateLegDrive(s,pose(l,r,scale),t,t);
function ready(scale=1){const s=createLegDrive();for(const t of [0,35,70])up(s,0,0,t,scale);assert.ok(s.ready);return s;}
test('distant hips and knees alone calibrate in three samples and a small clear step reacts on the first frame',()=>{
 const s=ready(.23);assert.equal(up(s,.035,0,100,.23),true);
 assert.equal(s.count,1);assert.ok(consumeLegDrive(s,100,1/60)>0);
});
test('one step keeps finite longer travel through its return to neutral',()=>{
 const s=ready();up(s,.075,0,100);let total=0;
 for(let t=100;t<=690;t+=10){if(t%30===10)up(s,0,0,t);total+=consumeLegDrive(s,t,.01,2.5);}
 assert.ok(total>2.5&&total<4.5,'distance '+total);assert.equal(s.count,1);
});
test('alternating steps count independently while a held knee does not repeat',()=>{
 const s=ready();up(s,.065,0,100);for(let t=130;t<700;t+=30)up(s,.065,0,t);
 assert.equal(s.count,1);up(s,0,0,715);up(s,0,.06,745);assert.equal(s.count,2);
 up(s,0,0,800);up(s,.06,0,860);assert.equal(s.count,3);
});
test('hands, global body bob and symmetric knees cannot start locomotion',()=>{
 const s=ready();
 for(let t=100;t<=1000;t+=30){const k=.045*Math.sin(t/60),p=pose(k,k,1,.035*Math.sin(t/50));p[15].x=.5+.35*Math.sin(t/20);p[16].y=.5+.3*Math.cos(t/30);updateLegDrive(s,p,t,t);}
 assert.equal(s.count,0);assert.equal(consumeLegDrive(s,1000,.016),0);
});
test('single noisy sample, stale packet and loss of one knee are safe',()=>{
 const s=ready(),p=pose(.065,0);p[25].visibility=.52;
 assert.equal(updateLegDrive(s,p,100,100),false);up(s,0,0,135);
 assert.equal(s.count,0);assert.equal(up(s,.07,0,165),true);
 const lost=pose(.07,0);lost[24].visibility=.1;updateLegDrive(s,lost,190,190);
 assert.equal(consumeLegDrive(s,190,.016),0);
 assert.equal(updateLegDrive(s,pose(0,.1),150,900),false);
 resetLegDrive(s);assert.equal(s.count,1);assert.equal(s.ready,false);
});
test('travel expires even if no new pose packets arrive',()=>{
 const s=ready();up(s,.1,0,100);assert.ok(consumeLegDrive(s,140,.016)>0);
 assert.equal(consumeLegDrive(s,430,.016),0);
});
