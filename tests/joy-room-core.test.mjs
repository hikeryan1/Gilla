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
test('first trigger prepares contact without a launch or phantom anchor',()=>{const {s,step}=make();assert.equal(step(10).contacts.left,'ready');assert.equal(s.anchors.left,null);assert.equal(s.pos.z,3.5);assert.equal(s.hopCount,0);});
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
test('simultaneous two-hand strokes combine one stronger bounded impulse',()=>{
 const one=make(),two=make();hop(one);
 two.step(10,track(10),track(10,.01,.6),both);two.step(43,track(43,.01,.4,.415),track(43,.01,.6,.415),both);
 assert.equal(two.s.hopCount,1);const a=Math.hypot(one.s.velocity.x,one.s.velocity.z),b=Math.hypot(two.s.velocity.x,two.s.velocity.z);assert.ok(b>a&&b<=a*1.21);assert.ok(two.s.anchors.left&&two.s.anchors.right);
});
test('raising a held controller re-arms it for another hop',()=>{
 const m=make();hop(m);land(m);m.step(750,track(750,.01,.4,.35));m.step(783,track(783,.01,.4,.415));assert.equal(m.s.hopCount,2);
});
test('alternating hands add velocity immediately while airborne',()=>{
 const m=make();m.step(10,track(10),track(10,.01,.6),both);
 m.step(43,track(43,.01,.4,.415),track(43,.01,.6),both);
 for(let t=76;t<=175;t+=33)m.step(t,track(t,.01,.4,.415),track(t,.01,.6),both);
 const prior=Math.abs(m.s.velocity.z);m.step(208,track(208,.01,.4,.415),track(208,.01,.6,.42),both);
 assert.equal(m.s.hopCount,2);assert.ok(Math.abs(m.s.velocity.z)>prior);assert.ok(m.s.pos.y>0);
 for(let t=241;t<950;t+=33)m.step(t,track(t,.01,.4,.415),track(t,.01,.6,.42),both);
 assert.equal(m.s.hopCount,2);assert.equal(m.s.pos.y,0);assert.equal(m.s.velocity.z,0);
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
 const m=make();m.s.pos.z=ROOM.minZ+.82;assert.equal(m.step(10,track(10,.01,.5,.35)).contacts.left,'ready');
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
test('an alternating pushing hand leaving view immediately removes its momentum without replay',()=>{
 const m=make();m.step(10,track(10),track(10,.01,.6),both);
 m.step(43,track(43,.01,.4,.415),track(43,.01,.6),both);
 for(let t=76;t<=175;t+=33)m.step(t,track(t,.01,.4,.415),track(t,.01,.6),both);
 m.step(208,track(208,.01,.4,.415),track(208,.01,.6,.42),both);assert.equal(m.s.hopCount,2);
 const z=m.s.pos.z;m.step(241,track(241,.01,.4,.415),null,both);assert.equal(m.s.velocity.z,0);assert.equal(m.s.pos.z,z);
 for(let t=274;t<950;t+=33)m.step(t,track(t,.01,.4,.415),null,both);
 assert.equal(m.s.hopCount,2);assert.equal(m.s.pos.y,0);assert.equal(m.s.pos.z,z);
});
test('ground contact holds its world point as the avatar moves and releases at the arm limit',()=>{
 const m=make();hop(m);const a=m.s.anchors.left;assert.ok(a);const point={...a.point},z=m.s.pos.z;
 m.step(76,track(76,.01,.4,.415));assert.deepEqual(m.s.anchors.left.point,point);assert.ok(m.s.pos.z<z);
 land(m,76);assert.equal(m.s.anchors.left,null);
});
test('a diagonal push steers opposite the measured lateral stroke',()=>{
 for(const x of [.32,.48]){const m=make();m.step(10);m.step(43,track(43,.01,x,.415));assert.equal(m.s.hopCount,1);assert.ok(Math.sign(m.s.velocity.x)===Math.sign(.4-x));assert.ok(m.s.velocity.z<0);}
});
test('gravity lowers upward velocity each substep without fixed hop distance',()=>{
 const m=make();hop(m,.065);let vy=m.s.velocity.y,z=m.s.pos.z;
 m.step(76,track(76,.01,.4,.415));assert.ok(m.s.velocity.y<vy);assert.ok(m.s.pos.z<z);assert.equal(m.s.hopCount,1);
 for(let t=109;t<1200;t+=33)m.step(t,track(t,.01,.4,.415));
 assert.equal(m.s.pos.y,0);assert.equal(m.s.velocity.z,0);
});
test('one timestamp can never apply the same impulse twice',()=>{
 const m=make();hop(m);const count=m.s.hopCount,velocity=m.s.velocity.z;
 m.step(76,track(43,.01,.4,.415));assert.equal(m.s.hopCount,count);assert.ok(Math.abs(m.s.velocity.z)<Math.abs(velocity));
});
test('virtual wall recoil pushes away from an actual room boundary',()=>{
 const m=make();m.s.pos.z=ROOM.maxZ-.55;const yaw=Math.PI;
 // Front-facing wrist now points toward the south wall. Apparent reach is
 // deliberately changed on a held controller, producing an inward stroke.
 m.step(10,track(10,.02,.5,.35),null,left,{yaw});m.step(43,track(43,.013,.5,.35),null,left,{yaw});assert.equal(m.s.hopCount,0);m.step(76,track(76,.007,.5,.35),null,left,{yaw});
 assert.ok(m.s.velocity.z<0);assert.equal(m.s.hopCount,1);assert.ok(m.s.pos.z<ROOM.maxZ-.55);
});

test('AprilTag relative roll affects the visual wrist orientation, with mirror correction',()=>{
 const a={...track(0,.01),relativeRoll:.6};
 assert.equal(localHand(a,.01,'environment').roll,.6);
 assert.equal(localHand(a,.01,'user').roll,-.6);
 assert.equal(localHand(a,.01,'user',true).roll,.6);
});

test('AprilTag movement uses raw positions even when the rendered wrist lags',()=>{
 const m=make();
 const tag=(t,y,held=true)=>({...track(t,.01,.4,.35),tagId:0,motionX:.4,motionY:y,captureHeld:held});
 m.step(10,tag(10,.35));m.step(76,tag(76,.375));
 assert.equal(m.s.hopCount,1);assert.ok(m.s.pos.z<3.5);
});
test('a small held AprilTag push works at 10 FPS and ignores marker size flutter',()=>{
 const m=make();
 const tag=(t,y,area=.01)=>({...track(t,area,.4,.35),tagId:0,motionX:.4,motionY:y,captureHeld:true});
 m.step(10,tag(10,.35));m.step(110,tag(110,.362,.004));
 assert.equal(m.s.hopCount,0);
 m.step(210,tag(210,.375,.025));
 assert.equal(m.s.hopCount,1);assert.ok(m.s.pos.z<3.5);
});
test('a pre-press image can prime but cannot itself launch a push',()=>{
 const m=make(),tag=(t,y,held)=>({...track(t,.01,.4,y),tagId:0,motionX:.4,motionY:y,captureHeld:held});
 m.step(10,tag(10,.35,false),null,none);
 m.step(25,tag(10,.35,false));
 m.step(43,tag(43,.39,true));
 assert.equal(m.s.hopCount,1);
 const n=make();n.step(10,tag(10,.35,false));n.step(43,tag(43,.45,false));assert.equal(n.s.hopCount,0);
});
test('raw measured AprilTag jitter does not cause virtual movement while gripped',()=>{
 const m=make();
 for(let i=0;i<80;i++)m.step(i*33,{...track(i*33,.01,.4,.35),tagId:0,motionX:.4+Math.sin(i)*.002,motionY:.35+Math.sin(i*.7)*.004,captureHeld:true});
 assert.equal(m.s.hopCount,0);assert.equal(m.s.travel,0);
});
test('a downward push next to an ordinary wall is not mistaken for a wall recoil',()=>{
 const m=make();m.s.pos.z=ROOM.minZ+.80;m.s.pos.x=4;
 m.step(10,track(10,.01,.4,.35));m.step(60,track(60,.01,.4,.41));
 assert.equal(m.s.hopCount,1);
});

test('one blurred interior tag frame can bridge a small measured stroke without blind motion',()=>{
 const m=make(),tag=(t,y)=>({...track(t,.01,.4,y),tagId:0,motionX:.4,motionY:y,captureHeld:true});
 m.step(10,tag(10,.35));
 m.step(43,{...tag(10,.35),visible:false});
 assert.equal(m.s.hopCount,0);assert.equal(m.s.travel,0);assert.equal(m.s.contacts.left,null);
 m.step(76,tag(76,.39));
 assert.equal(m.s.hopCount,1);assert.ok(m.s.travel>0);
});
test('reappearance after a long or edge occlusion cannot bridge into a false push',()=>{
 const tag=(t,x,y)=>({...track(t,.01,x,y),tagId:0,motionX:x,motionY:y,captureHeld:true});
 for(const [x,end] of [[.4,210],[.97,76]]){
  const m=make();m.step(10,tag(10,x,.35));m.step(43,{...tag(10,x,.35),visible:false});
  m.step(end,tag(end,x,.41));assert.equal(m.s.hopCount,0);assert.equal(m.s.travel,0);
 }
});
