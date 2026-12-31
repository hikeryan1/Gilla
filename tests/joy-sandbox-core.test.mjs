import test from 'node:test';
import assert from 'node:assert/strict';
import {createSandbox,stepSandbox,objectButtons} from '../joy-sandbox-core.js';
import {ROOM} from '../joy-room-core.js';
const available={left:true,right:true};
const bounds=ROOM,player={x:0,y:0,z:3.5};
test('verified paired Joy-Con layout maps X to right and D-pad down to left',()=>{
 const buttons=Array.from({length:17},(_,i)=>({pressed:i===3||i===13,value:0}));
 assert.deepEqual(objectButtons([{id:'Joy-Con (L/R) Extended Gamepad',buttons}]),{left:true,right:true,available});
 assert.deepEqual(objectButtons([{id:'Joy-Con (L) Gamepad',buttons}]),{left:false,right:false,available:{left:false,right:false}});
});
test('each virtual hand can independently pick up and drop a nearby object',()=>{
 const s=createSandbox(),a=s.objects[0],b=s.objects[1],hands={left:{...a.pos},right:{...b.pos}};
 const frame=(left,right)=>stepSandbox(s,{bounds,player,dt:.016,hands,buttons:{left,right,available}});
 frame(true,true);assert.ok(s.held.left&&s.held.right);assert.notEqual(s.held.left,s.held.right);
 frame(true,true);assert.ok(s.held.left&&s.held.right);frame(false,true);assert.equal(s.held.left,null);assert.ok(s.held.right);
 frame(false,false);assert.equal(s.held.right,null);
});
test('free props fall to the floor and remain inside yellow-room boundaries',()=>{
 const s=createSandbox(),o=s.objects[0];o.pos.y=2;o.velocity.x=30;
 for(let i=0;i<120;i++)stepSandbox(s,{bounds,player,dt:.016,buttons:{available}});
 assert.ok(o.pos.y>=o.r&&o.pos.y<o.r+.05);assert.ok(o.pos.x<=bounds.maxX-o.r);
});
test('a hand releases its object when planted on a wall or floor',()=>{
 const s=createSandbox(),o=s.objects[0],hands={left:{...o.pos}};
 stepSandbox(s,{bounds,player,dt:.016,hands,buttons:{left:true,available}});assert.ok(s.held.left);
 stepSandbox(s,{bounds,player,dt:.016,hands,buttons:{left:true,available},anchors:{left:{type:'wall'}}});assert.equal(s.held.left,null);
});
test('explicit pickup button mappings work on raw separate Joy-Cons and can reconnect',()=>{
 const d={id:'Joy-Con (R) Gamepad',key:'0|Joy-Con (R) Gamepad',buttons:Array.from({length:17},(_,i)=>({pressed:i===2,value:0}))};
 const saved={right:{id:d.id,key:'old',button:2}};
 assert.deepEqual(objectButtons([d],saved),{left:false,right:true,available:{left:false,right:true}});
});
test('a nearby object is identified before pickup and an assisted grab needs the button',()=>{
 const s=createSandbox(),hands={left:{x:-.4,y:1.1,z:3.1},right:{x:.4,y:1.1,z:3.1}};
 const step=(left,right)=>stepSandbox(s,{bounds,player,dt:.016,hands,buttons:{left,right,available}});
 step(false,false);assert.equal(s.targets.left,'amber-cube');assert.equal(s.targets.right,'blue-ball');assert.equal(s.held.left,null);
 step(true,true);assert.equal(s.held.left,'amber-cube');assert.equal(s.held.right,'blue-ball');
 step(false,false);assert.equal(s.held.left,null);assert.equal(s.held.right,null);
});
test('pickup assist does not acquire objects far from the avatar',()=>{
 const s=createSandbox();stepSandbox(s,{bounds,player:{x:0,y:0,z:8},dt:.016,hands:{left:{x:0,y:1,z:7}},buttons:{left:true,available}});
 assert.equal(s.held.left,null);
});
