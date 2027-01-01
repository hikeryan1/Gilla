import test from 'node:test';
import assert from 'node:assert/strict';
import {roomStep,createRoomState} from '../joy-room-core.js';
const available={left:true,right:true};
const env={resolve:(_,p)=>p,resolveHand:(_,p)=>p,surface:()=> 'floor'};
function run(period,{duration=3.4,rate=60,prepare=true,holdPush=false}={}){
 const state=createRoomState(),hops=[],speeds=[],contacts=[];let high=0,old=0,postRelease;
 for(let i=0;i<Math.ceil((duration+1.2)*rate);i++){
  const t=i/rate,held=t<duration,press=t>=.2&&held&&(holdPush||(t-.2)%period<.043);
  const trigger={left:press,right:prepare&&held,available};
  const r=roomStep(state,{at:t*1000,dt:1/rate,trigger,cameraOn:false,buttonControl:{mode:'dual',profile:'rhythm',trigger,shoulders:{},enabled:true},sensitivity:1.65,environment:env});
  high=Math.max(high,state.pos.y);
  if(r.contacts.left==='floor'&&r.contacts.right==='floor')contacts.push(t);
  if(old!==state.hopCount){old=state.hopCount;hops.push({t,speed:r.speed});}
  if(t>1.2&&t<duration-.15)speeds.push(r.speed);
  if(t>duration+.1&&postRelease===undefined)postRelease=state.hopCount;
 }
 return {state,hops,speeds,high,contacts,postRelease};
}
test('fast taps build a progressive bounded speed and maintain short, contact-driven hops',()=>{
 const fast=run(.1),slow=run(.75);
 assert.ok(fast.state.travel>slow.state.travel*2);assert.ok(fast.hops.length>=8);assert.ok(fast.contacts.length>8);
 assert.ok(fast.high<.16);assert.ok(Math.max(...fast.speeds)<8.4);assert.ok(Math.min(...fast.speeds)>2.5);
 assert.ok(fast.hops[2].speed>fast.hops[0].speed);
 assert.equal(fast.state.hopCount,fast.postRelease);assert.equal(fast.state.pos.y,0);assert.ok(Math.hypot(fast.state.velocity.x,fast.state.velocity.z)<.15);
});
test('holding ZL never spams pushes and ZL without preparation never moves',()=>{
 const held=run(.1,{holdPush:true}),unprepared=run(.1,{prepare:false});
 assert.equal(held.hops.length,1);assert.equal(unprepared.hops.length,0);assert.equal(unprepared.state.travel,0);
});
test('one deliberate ZR tap still prepares a single later push',()=>{
 const s=createRoomState();
 for(let i=0;i<100;i++){
  const t=i/60,trigger={left:i===20,right:i===2,available};
  roomStep(s,{at:t*1000,dt:1/60,trigger,cameraOn:false,buttonControl:{mode:'dual',profile:'rhythm',trigger,enabled:true},environment:env,sensitivity:1.65});
 }
 assert.equal(s.hopCount,1);assert.ok(s.travel>.5);
});
test('60 and 120 Hz simulations give comparable distance for a sustained tapping rhythm',()=>{
 const a=run(.25,{rate:60}),b=run(.25,{rate:120});
 assert.ok(Math.abs(a.state.travel-b.state.travel)/Math.max(a.state.travel,b.state.travel)<.13);
 assert.ok(Math.abs(a.hops.length-b.hops.length)<=2);
});
