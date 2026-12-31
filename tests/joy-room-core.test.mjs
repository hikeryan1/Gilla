import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoomState,roomStep,localHand,visualWrist,extendedWrist,ROOM} from '../joy-room-core.js';
const both={left:true,right:true,available:{left:true,right:true}},none={left:false,right:false,available:{left:true,right:true}},left={left:true,right:false,available:{left:true,right:true}},right={left:false,right:true,available:{left:true,right:true}};
const track=(t,area=.01,x=.4,y=.35)=>({visible:true,x,y,area,t});
const make=()=>{
 const s=createRoomState();
 function step(t,l=track(t),r=null,tr=left,extra={}){return roomStep(s,{tracks:{left:l,right:r},neutral:{left:.01,right:.01},trigger:tr,facing:'environment',yaw:0,at:t,dt:1/30,...extra});}
 return {s,step};
};
function hop(m,delta=.065,extra={}){m.step(10);return m.step(43,track(43,.01,.4,.35+delta),null,left,extra);}
function land(m,start=43,tr=left,y=.415){for(let t=start+33;t<start+650;t+=33)m.step(t,track(t,.01,.4,y),null,tr);}
test('front and rear camera depth map the correct reach direction',()=>{
 const a=track(0,.02);assert.ok(localHand(a,.01,'environment').z>-.85);assert.ok(localHand(a,.01,'user').z<-.85);
 assert.ok(localHand(track(0,.01,.2),.01,'user').x>0);assert.equal(localHand({...a,visible:false},.01,'user'),null);
});
test('pressing ZL extends only the left arm and does not move the player',()=>{
 const {s,step}=make();step(10,track(10),track(10,.01,.6));step(43,track(43),track(43,.01,.6));
 assert.ok(s.extension.left>.98);assert.equal(s.extension.right,0);assert.equal(s.pos.z,3.5);assert.equal(s.hopCount,0);
});
test('ZR independently extends only the right arm and a short downstroke hops',()=>{
 const {s,step}=make();step(10,track(10),track(10,.01,.6),right);
 step(43,track(43),track(43,.01,.6,.42),right);
 assert.equal(s.extension.left,0);assert.ok(s.extension.right>.98);assert.ok(s.pos.y>0&&s.pos.z<3.5);assert.equal(s.hopCount,1);
});
test('trigger release returns the extension smoothly to the natural wrist',()=>{
 const {s,step}=make();step(10);step(43);const before=s.extension.left;step(76,track(76),null,none);
 assert.ok(s.extension.left>0&&s.extension.left<before);for(let t=109;t<500;t+=33)step(t,track(t),null,none);
 assert.ok(s.extension.left<.001);
});
test('a straight arm retains its measured direction and nearly full bone reach',()=>{
 const a={x:-.31,y:1.13,z:.06},b={x:-.5,y:.9,z:-.8};
 const p=extendedWrist(a,b,1.45,1),r=extendedWrist(a,b,1.45,0),d=Math.hypot(p.x-a.x,p.y-a.y,p.z-a.z);
 assert.ok(d>1.44&&d<1.45);assert.deepEqual(r,b);assert.ok(Math.abs((p.x-a.x)/(p.z-a.z)-(b.x-a.x)/(b.z-a.z))<1e-8);
});
test('first trigger contact anchors without a launch',()=>{const {s,step}=make();assert.equal(step(10).contacts.left,'floor');assert.equal(s.pos.z,3.5);assert.equal(s.hopCount,0);});
test('downstroke creates a forward arc, lands at ground level, then stops',()=>{
 const m=make(),r=hop(m);assert.equal(r.hopping,true);const first=m.s.pos.y;assert.ok(first>0&&m.s.pos.z<3.5);
 m.step(76,track(76,.01,.4,.415));m.step(109,track(109,.01,.4,.415));assert.ok(m.s.pos.y>first);
 land(m,109);const z=m.s.pos.z;assert.equal(m.s.pos.y,0);assert.equal(m.s.hopCount,1);assert.ok(z<2.8);
 m.step(900,track(900,.01,.4,.415));assert.equal(m.s.pos.z,z);
});
test('a single continuous downward stroke never launches twice',()=>{
 const m=make();m.step(10);
 for(let i=1;i<11;i++)m.step(10+i*33,track(10+i*33,.01,.4,.35+i*.025));
 land(m,340,left,.60);assert.equal(m.s.hopCount,1);
});
test('two small consecutive observations are enough to recognize a short stroke',()=>{
 const m=make();m.step(10);m.step(43,track(43,.01,.4,.362));assert.equal(m.s.hopCount,0);
 m.step(76,track(76,.01,.4,.375));assert.equal(m.s.hopCount,1);
});
test('a larger or faster deliberate downstroke produces a longer hop',()=>{
 const soft=make(),hard=make();soft.step(10);soft.step(43,track(43,.01,.4,.365));soft.step(76,track(76,.01,.4,.38));
 hop(hard,.10);land(soft,76,left,.38);land(hard,43,left,.45);
 assert.ok(soft.s.travel>0&&hard.s.travel>soft.s.travel);assert.ok(hard.s.travel<=2.8+1e-6);
});
test('simultaneous two-hand downstrokes make a single slightly stronger hop',()=>{
 const one=make(),two=make();hop(one);
 two.step(10,track(10),track(10,.01,.6),both);two.step(43,track(43,.01,.4,.415),track(43,.01,.6,.415),both);
 assert.equal(two.s.hopCount,1);assert.ok(two.s.hop.distance>one.s.hop.distance&&two.s.hop.distance<one.s.hop.distance*1.2);
});
test('raising a held controller re-arms it for another hop',()=>{
 const m=make();hop(m);land(m);m.step(750,track(750,.01,.4,.35));m.step(783,track(783,.01,.4,.415));assert.equal(m.s.hopCount,2);
});
test('alternating hands can chain one measured stroke into the next landed hop',()=>{
 const m=make();m.step(10,track(10),track(10,.01,.6),both);
 m.step(43,track(43,.01,.4,.415),track(43,.01,.6),both);
 for(let t=76;t<=175;t+=33)m.step(t,track(t,.01,.4,.415),track(t,.01,.6),both);
 m.step(208,track(208,.01,.4,.415),track(208,.01,.6,.42),both);
 assert.ok(m.s.queued);for(let t=241;t<950;t+=33)m.step(t,track(t,.01,.4,.415),track(t,.01,.6,.42),both);
 assert.equal(m.s.hopCount,2);assert.equal(m.s.pos.y,0);assert.equal(m.s.queued,null);
});
test('front and rear cameras use downward motion rather than size changes',()=>{
 for(const facing of ['user','environment']){
  const m=make();m.step(10,track(10),null,left,{facing});
  m.step(43,track(43,.02),null,left,{facing});m.step(76,track(76,.005),null,left,{facing});assert.equal(m.s.hopCount,0);
  m.step(109,track(109,.005,.4,.415),null,left,{facing});assert.equal(m.s.hopCount,1);
 }
});
test('unpressed buttons, unmapped or disconnected devices cannot propel avatar',()=>{
 const m=make();m.step(10,track(10),null,none);m.step(43,track(43,.01,.4,.5),null,none);
 const unavailable={...left,available:{left:false,right:true}};m.step(76,track(76),null,unavailable);m.step(109,track(109,.01,.4,.5),null,unavailable);
 assert.equal(m.s.pos.z,3.5);assert.equal(m.s.hopCount,0);
});
test('quiet jitter, lateral motion, and raising controllers do not launch',()=>{
 const m=make();for(let i=0;i<80;i++)m.step(i*33,track(i*33,.01,.4+Math.sin(i/10)*.12,.35+Math.sin(i)*.003));
 m.step(2673,track(2673,.01,.4,.29));assert.equal(m.s.hopCount,0);assert.equal(m.s.pos.z,3.5);
});
test('releasing a trigger lets the already-launched finite arc land but cannot launch another',()=>{
 const m=make();hop(m);const z=m.s.pos.z;land(m,43,none,.45);assert.ok(m.s.pos.z<z);assert.equal(m.s.pos.y,0);assert.equal(m.s.hopCount,1);
 const landed=m.s.pos.z;m.step(900,track(900,.01,.4,.52),null,none);assert.equal(m.s.pos.z,landed);
});
test('tracking loss and orientation pause stop horizontal travel immediately',()=>{
 for(const reason of ['loss','turn','disconnect']){
  const m=make();hop(m);const z=m.s.pos.z;
  m.step(76,reason==='loss'?null:track(76,.01,.4,.42),null,reason==='disconnect'?{...left,available:{left:false,right:true}}:left,{allow:reason!=='turn'});
  assert.equal(m.s.pos.z,z);assert.equal(m.s.contacts.left,null);
  land(m,76);assert.equal(m.s.pos.z,z);assert.equal(m.s.pos.y,0);
 }
});
test('reacquisition anchors without an impulse and holds the off-screen visual pose',()=>{
 const m=make();m.step(10);m.step(43);const pose={...m.s.visualHands.left};
 m.step(76,{...track(76,.003,.98,.89),partial:true});assert.deepEqual(m.s.visualHands.left,pose);
 m.step(109,track(109,.005,.93,.85));assert.equal(m.s.hopCount,0);
 assert.ok(Math.hypot(m.s.visualHands.left.x-pose.x,m.s.visualHands.left.y-pose.y,m.s.visualHands.left.z-pose.z)<.16);
 m.step(142,track(109,.005,.93,.85));m.step(500,track(109,.005,.93,.85));assert.equal(m.s.hopCount,0);
});
test('yaw controls the hop direction',()=>{const m=make();hop(m,.065,{yaw:Math.PI/2});assert.ok(m.s.pos.x<0);assert.ok(Math.abs(m.s.pos.z-3.5)<1e-8);});
test('near the climb wall a downward stroke climbs rather than hops',()=>{
 const m=make();m.s.pos.z=ROOM.minZ+.82;assert.equal(m.step(10,track(10,.01,.5,.35)).contacts.left,'wall');
 m.step(43,track(43,.01,.5,.47));assert.ok(m.s.pos.y>0);assert.equal(m.s.hopCount,0);
 const h=m.s.pos.y;m.step(76,track(76,.01,.5,.47),null,none);assert.ok(m.s.pos.y<h);
});
test('room boundaries clamp a forward hop',()=>{const m=make();m.s.pos.z=ROOM.minZ+.321;hop(m);land(m);assert.ok(m.s.pos.z>=ROOM.minZ+.32);});
test('lower camera frame rates still recognize deliberate downstrokes',()=>{const m=make();m.step(10);m.step(190,track(190,.01,.4,.42));assert.equal(m.s.hopCount,1);});
test('wrist targets project to the actual viewport and respond to pitch',()=>{
 const a=localHand(track(0,.01,.75,.25),.01,'environment'),r=visualWrist(a,{aspect:2,pitch:0,fov:77}),n=visualWrist(a,{aspect:2,pitch:.4,fov:77});
 const tangent=Math.tan(77*Math.PI/360);assert.ok(Math.abs(r.x/(-r.z*tangent*2)-.5)<1e-8);
 assert.ok(Math.abs((r.y-ROOM.eye)/(-r.z*tangent)-.5)<1e-8);assert.ok(n.y>r.y);
});
test('button extension is independent of camera tracking but cannot propel an untracked hand',()=>{
 const m=make();m.step(10,null,null,left);m.step(43,null,null,left);
 assert.ok(m.s.extension.left>.98);assert.equal(m.s.extension.right,0);assert.equal(m.s.hopCount,0);
});
test('queued hop is discarded when its pushing hand leaves view before landing',()=>{
 const m=make();m.step(10,track(10),track(10,.01,.6),both);
 m.step(43,track(43,.01,.4,.415),track(43,.01,.6),both);
 for(let t=76;t<=175;t+=33)m.step(t,track(t,.01,.4,.415),track(t,.01,.6),both);
 m.step(208,track(208,.01,.4,.415),track(208,.01,.6,.42),both);assert.ok(m.s.queued);
 m.step(241,track(241,.01,.4,.415),null,both);assert.equal(m.s.queued,null);
 for(let t=274;t<950;t+=33)m.step(t,track(t,.01,.4,.415),null,both);
 assert.equal(m.s.hopCount,1);
});
