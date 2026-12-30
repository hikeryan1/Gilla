import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createIndexSteer,updateIndexSteer,consumeIndexSteer,indexPose} from '../index-steer-core.js';
const point=(x=.5,y=.5,held=false)=>({x,y,scale:.30,pointing:true,held});
const pair=(p)=>[p,null];
test('one index with folded fingers activates; fist or open palm cannot',()=>{
 const a=Array.from({length:21},()=>({x:0,y:0,z:0}));
 a[0]={x:0,y:0,z:0};
 for(let f=0;f<4;f++){
  const b=5+f*4,x=(f-1.5)*.022;
  const ys=f===0?[-.07,-.10,-.13,-.16]:[-.07,-.10,-.08,-.055];
  ys.forEach((y,i)=>a[b+i]={x,y,z:0});
 }
 assert.equal(indexPose(a,a,1),true);
 a[8].y=-.055;a[7].y=-.08;assert.equal(indexPose(a,a,1),false);
 for(let f=0;f<4;f++)for(let i=0;i<4;i++)a[5+f*4+i].y=-.07-i*.03;
 assert.equal(indexPose(a,a,1),false);
});
test('a slight swipe rotates promptly, and holding still does not keep spinning',()=>{
 const s=createIndexSteer();
 updateIndexSteer(s,pair(point()),100,100);
 updateIndexSteer(s,pair(point(.53)),135,135);
 let total=0;
 for(let t=135;t<250;t+=10){total+=consumeIndexSteer(s,t,.01).yaw;}
 assert.ok(total>.42&&total<.65, 'yaw '+total);
 for(let t=250;t<650;t+=20){updateIndexSteer(s,pair(point(.53)),t,t);total+=consumeIndexSteer(s,t,.02).yaw;}
 assert.ok(total<.65);assert.equal(s.yaw,0);
});
test('jitter below deadband, two index fingers, held items and release never cause a turn',()=>{
 const s=createIndexSteer();
 updateIndexSteer(s,[point(),point()],0,0);assert.equal(s.owner,null);
 updateIndexSteer(s,pair(point(.5,.5,true)),35,35);assert.equal(s.owner,null);
 updateIndexSteer(s,pair(point()),70,70);updateIndexSteer(s,pair(point(.501)),105,105);
 assert.equal(consumeIndexSteer(s,105,.016).yaw,0);
 updateIndexSteer(s,pair(point(.55)),140,140);updateIndexSteer(s,[null,null],170,170);
 assert.equal(consumeIndexSteer(s,170,.016).yaw,0);
});
