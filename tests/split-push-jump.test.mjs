import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoomState,roomStep} from '../joy-room-core.js';
import {createWideHalls} from '../wide-halls-core.js';
import {readPadControls,CONTROLS,learnBinding} from '../joy-pad-core.js';
import {readGamepads} from '../controller-test-core.js';
const env={resolve:(_,p)=>p,resolveHand:(_,p)=>p,surface:()=> 'floor'};
const run=({mode='split',environment=env,state=createRoomState(),rate=120}={})=>{
 let t=0;const poses=new Set(),contacts=new Set();
 const step=(n,{left=false,right=false,available={left:true,right:true},jump=false,jumpAvailable=true,enabled=true,assist=false,climbControl=null,yaw=0}={})=>{
  for(let i=0;i<n;i++){
   t+=1/rate;const trigger={left,right,available};
   const r=roomStep(state,{at:t*1000,dt:1/rate,yaw,cameraOn:false,trigger,environment,sensitivity:1.65,buttonControl:{mode,profile:'rhythm',trigger,enabled},jumpControl:{pressed:jump,available:jumpAvailable,enabled,assist},climbControl});
   for(const k of ['left','right']){if(r.poses[k])poses.add(k);if(r.contacts[k]==='floor')contacts.add(k);}
  }return state;
 };
 return {state,step,poses,contacts};
};
test('each trigger directly pushes only its own palm, with no prep or repeat while held',()=>{
 for(const side of ['left','right']){
  const m=run();m.step(8);m.step(180,{[side]:true});
  assert.equal(m.state.hopCount,1);assert(m.state.travel>.7);assert.deepEqual([...m.poses],[side]);assert.deepEqual([...m.contacts],[side]);
  m.step(140);assert.equal(m.state.hopCount,1);assert.equal(m.state.pos.y,0);
 }
});
test('both triggers together make one bounded push; alternating fast taps work',()=>{
 const m=run();m.step(8);m.step(1,{left:true,right:true});m.step(120);
 assert.equal(m.state.hopCount,1);assert.equal(m.contacts.size,2);
 const a=run();a.step(8);
 for(let k=0;k<20;k++){a.step(3,{[k%2?'right':'left']:true});a.step(13);}
 a.step(120);assert(a.state.hopCount>=7);assert(a.state.travel>5);assert.equal(a.contacts.size,2);
});
test('one isolated push travels a modest amount farther than v34 dual rhythm',()=>{
 const old=run({mode:'dual'});old.step(8);old.step(8,{right:true});old.step(2,{right:true,left:true});old.step(120,{right:true});old.step(120);
 const newer=run();newer.step(8);newer.step(2,{right:true});newer.step(240);
 const ratio=newer.state.travel/old.state.travel;
 assert(ratio>1.05&&ratio<1.20,'distance ratio '+ratio);
});
test('single available controller can push; disconnect/reconnect held never pops a new push',()=>{
 const m=run();m.step(5,{available:{left:true,right:false}});m.step(2,{left:true,available:{left:true,right:false}});m.step(60,{available:{left:true,right:false}});assert.equal(m.state.hopCount,1);
 m.step(60,{right:true});assert.equal(m.state.hopCount,1);m.step(2);m.step(2,{right:true});m.step(80);assert.equal(m.state.hopCount,2);
});
test('B jumps in place, holding B and mid-air taps do not double jump',()=>{
 const m=run();m.step(5);let apex=0;
 for(let i=0;i<200;i++){m.step(1,{jump:i===0||i>=20});apex=Math.max(apex,m.state.pos.y);}
 assert(apex>.70&&apex<.81);assert.equal(m.state.pos.y,0);assert.equal(m.state.travel,0);assert.equal(m.state.hopCount,0);assert(!m.state.jump.active);
 m.step(2);m.step(1,{jump:true});assert(m.state.velocity.y>3);
});
test('jump does not fire on connection or while mapping, Space fallback jumps, and floor collision works',()=>{
 const world=createWideHalls(),state=createRoomState();Object.assign(state.pos,world.spawn);
 const m=run({environment:world.environment,state});m.step(5,{jumpAvailable:false});m.step(80,{jump:true});assert.equal(state.pos.y,0);
 m.step(5,{enabled:false,jump:true});m.step(60,{jump:true});assert.equal(state.pos.y,0);
 m.step(1,{assist:true});assert(state.jump.active);m.step(200);assert.equal(state.pos.y,0);assert(world.floors[0].clear(state.pos));
});
test('Apple paired physical B is slot 1, standard B is slot 0; raw layouts can map B',()=>{
 const pad=(id,mapping,press=[])=>readGamepads([{id,index:0,mapping,axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:press.includes(i),value:Number(press.includes(i))}))}]);
 const apple='Joy-Con (L/R) Extended Gamepad';
 assert(readPadControls(pad(apple,'',[1])).jumpButton.pressed);assert(!readPadControls(pad(apple,'',[0])).jumpButton.pressed);
 assert(readPadControls(pad('Standard Gamepad','standard',[0])).jumpButton.pressed);
 const id='Joy-Con (R) Gamepad',base=pad(id,''),pressed=pad(id,'',[10]),b=learnBinding(CONTROLS.find(c=>c.name==='jump'),base,base,pressed);
 assert.equal(b.index,10);assert(readPadControls(pressed,{jump:b}).jumpButton.pressed);
});
test('B tapped during a short push hop jumps on landing while retaining momentum',()=>{
 const m=run();m.step(8);m.step(2,{left:true});
 for(let i=0;i<60&&m.state.pos.y<.04;i++)m.step(1);
 assert(m.state.pos.y>=.04);m.step(1,{jump:true});
 let apex=0;for(let i=0;i<120;i++){m.step(1);apex=Math.max(apex,m.state.pos.y);}
 assert(apex>.70);assert(m.state.travel>1);assert.equal(m.state.hopCount,1);
});
test('two-palm chord travels substantially farther than a single press, with one bounded launch',()=>{
 const single=run(),double=run();
 for(const m of [single,double])m.step(8);
 single.step(2,{left:true});double.step(2,{left:true,right:true});
 single.step(240);double.step(240);
 const ratio=double.state.travel/single.state.travel;
 assert(ratio>2.1&&ratio<3.5,'distance ratio '+ratio);
 assert.equal(double.state.hopCount,1);assert.equal(double.state.pos.y,0);
});
test('slightly staggered overlapping triggers merge into a single powerful push at both sample rates',()=>{
 for(const rate of [60,120]){
  const double=run({rate}),stagger=run({rate});double.step(8);stagger.step(8);
  double.step(4,{left:true,right:true});double.step(rate*2);
  stagger.step(Math.round(rate*.05),{left:true});stagger.step(4,{left:true,right:true});stagger.step(rate*2);
  assert.equal(stagger.state.hopCount,1);assert.equal(stagger.contacts.size,2);
  assert(Math.abs(stagger.state.travel-double.state.travel)<.18,'staggered chord travel should match simultaneous');
 }
});
test('non-overlapping alternate taps do not gain a chord bonus; holding both does not repeat',()=>{
 const m=run();m.step(8);m.step(4,{left:true});m.step(2);m.step(4,{right:true});
 let chord=false;for(let i=0;i<120;i++){m.step(1);chord||=!!m.state.buttonPush.active?.chord;}
 assert(!chord);assert.equal(m.state.hopCount,2);
 const held=run();held.step(8);held.step(300,{left:true,right:true});assert.equal(held.state.hopCount,1);
});
test('Yellow Halls B jumps over twice as high, without repeated or midair jumps',()=>{
 const world=createWideHalls(),m=run({environment:world.environment});Object.assign(m.state.pos,world.spawn);m.step(5);let apex=0;
 for(let i=0;i<280;i++){m.step(1,{jump:i===0||i>=30});apex=Math.max(apex,m.state.pos.y);}
 assert(apex>2.06&&apex<=2.16);assert.equal(m.state.pos.y,0);assert.equal(m.state.hopCount,0);assert(m.state.travel>4.5&&m.state.travel<5);
});
test('held shoulder catches the wall during high jump then holds and releases',()=>{
 const world=createWideHalls(),s=createRoomState();Object.assign(s.pos,{x:-27,y:0,z:-57.2});const m=run({environment:world.environment,state:s});m.step(5);
 const grip={buttons:{left:true,right:false,available:{left:true,right:true}},enabled:true,mode:'auto'};
 m.step(1,{jump:true});m.step(32);assert(s.jump.active&&s.pos.y>1.4);m.step(50,{climbControl:grip});
 assert(s.anchors.left?.type==='wall');assert(s.climbing);assert(s.pos.y>2.1);const height=s.pos.y;m.step(150,{climbControl:grip});assert(Math.abs(s.pos.y-height)<.01);
 m.step(240,{climbControl:{...grip,buttons:{...grip.buttons,left:false}}});assert.equal(s.pos.y,0);
});
test('B has launch priority on a simultaneous shoulder press, then held grip catches',()=>{
 const w=createWideHalls(),s=createRoomState();Object.assign(s.pos,{x:-27,y:0,z:-57.2});const m=run({environment:w.environment,state:s});m.step(5);
 const grip={buttons:{left:true,right:false,available:{left:true,right:true}},enabled:true,mode:'auto'};
 m.step(1,{jump:true,climbControl:grip});assert(s.jump.active&&s.pos.y>0);m.step(65,{climbControl:grip});assert(s.climbing&&s.anchors.left);
});

test('V42 Yellow Halls pushes travel much farther and faster, still one launch per press',()=>{
 for(const chord of [false,true]){
  const sample=boosted=>{
   const world=createWideHalls(),state=createRoomState();Object.assign(state.pos,{x:-27,y:0,z:27});
   const m=run({environment:{...world.environment,pushProfile:boosted?world.environment.pushProfile:null},state});
   m.step(8);let fastest=0;
   for(let i=0;i<300;i++){m.step(1,{left:i<2,right:chord&&i<2});fastest=Math.max(fastest,Math.hypot(state.velocity.x,state.velocity.z));}
   assert.equal(state.hopCount,1);assert.equal(state.pos.y,0);assert.equal(Math.hypot(state.velocity.x,state.velocity.z),0);assert(world.floors[0].clear(state.pos));
   return {distance:state.travel,fastest};
  };
  const old=sample(false),next=sample(true);
  assert(next.distance>old.distance*1.5);assert(next.fastest>old.fastest*1.4);
 }
});
test('V42 B interrupts queued and active pushes immediately and never replays a held trigger',()=>{
 const world=createWideHalls(),state=createRoomState();Object.assign(state.pos,{x:-27,y:0,z:27});
 const m=run({environment:world.environment,state});m.step(8);
 m.step(2,{left:true,right:true});assert.equal(state.buttonPush.phase,'down');assert.equal(state.hopCount,0);
 m.step(1,{jump:true,left:true,right:true});
 assert(state.jump.active&&state.pos.y>0);assert.equal(state.buttonPush.phase,'idle');assert.equal(state.buttonPush.queue,null);assert.equal(state.buttonPush.active,null);assert.equal(state.anchors.left,null);assert.equal(state.anchors.right,null);
 m.step(240,{left:true,right:true});assert.equal(state.hopCount,0);assert.equal(state.pos.y,0);assert(state.travel>4.5&&state.travel<5);
 m.step(2);m.step(2,{left:true});m.step(100);assert.equal(state.hopCount,1);
});
test('V44 B during propulsion replaces old momentum with a forward jump from current height',()=>{
 const world=createWideHalls(),state=createRoomState();Object.assign(state.pos,{x:-27,y:0,z:27});
 const m=run({environment:world.environment,state});m.step(8);m.step(2,{right:true});
 for(let i=0;i<60&&state.pos.y<.04;i++)m.step(1);
 const before={...state.pos};assert(state.pos.y>=.04);assert(Math.hypot(state.velocity.x,state.velocity.z)>3);
 m.step(1,{left:true,jump:true});assert(state.jump.active&&state.pos.y>before.y);assert(state.pos.z<before.z);assert.equal(state.velocity.x,0);assert(state.velocity.z<-6.6&&state.velocity.z>-6.81);assert.equal(state.buttonPush.queue,null);
 let apex=state.pos.y;for(let i=0;i<220;i++){m.step(1,{left:true,jump:i===20});apex=Math.max(apex,state.pos.y);}
 assert(apex>before.y+2.05&&apex<=before.y+2.16);assert.equal(state.pos.y,0);assert.equal(state.hopCount,1);
});
test('V42 B releases an existing wall grip, blocks held shoulder until deliberately repressed',()=>{
 const world=createWideHalls(),state=createRoomState();Object.assign(state.pos,{x:-27,y:0,z:-57.2});
 const m=run({environment:world.environment,state});m.step(8);
 const grip={buttons:{left:true,right:false,available:{left:true,right:true}},enabled:true,mode:'auto'};
 m.step(60,{climbControl:grip});assert(state.climbing&&state.anchors.left);const before=state.pos.y;
 m.step(1,{jump:true,climbControl:grip});assert(state.jump.active&&state.pos.y>before);assert(!state.climbing);assert.equal(state.anchors.left,null);assert.equal(state.wallClimb.phase,'idle');
 m.step(15,{climbControl:grip});assert(state.jump.active&&!state.climbing);assert(!state.anchors.left);
 m.step(2,{climbControl:{...grip,buttons:{...grip.buttons,left:false}}});m.step(120,{climbControl:grip});
 assert(state.climbing&&state.anchors.left);
});

test('V44 forward jump uses facing direction and solid walls stop horizontal travel',()=>{
 const world=createWideHalls(),state=createRoomState();Object.assign(state.pos,{x:-27,y:0,z:27});
 const m=run({environment:world.environment,state});m.step(8);
 const before={...state.pos};
 m.step(1,{jump:true,yaw:Math.PI/2});assert(state.pos.x<before.x&&Math.abs(state.pos.z-before.z)<.001);
 m.step(220,{yaw:Math.PI/2});assert(state.pos.x<before.x-4.5&&state.pos.x>before.x-5);assert.equal(state.pos.y,0);
 const w=createWideHalls(),s=createRoomState();Object.assign(s.pos,{x:-27,y:0,z:-57.2});const n=run({state:s,environment:w.environment});n.step(8);n.step(1,{jump:true});
 for(let i=0;i<200;i++){n.step(1);assert(w.floors[0].clear(s.pos));}
 assert(s.travel<1);assert.equal(s.pos.y,0);
});
