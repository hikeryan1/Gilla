import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkshop,allModules,stepWorkshopControls,stepWorkshopPhysics,workshopGripTarget,workshopStatus,RESET_SECONDS} from '../joy-workshop-core.js';
const available={left:true,right:true},bounds={minX:-6.5,maxX:6.5,minZ:-8.5,maxZ:8.5};
const buttons=(left=false,right=false)=>({left,right,available});
function simulate(){
 const s=createWorkshop(),st=s.stations[0],p=kind=>st.parts.find(x=>x.kind===kind);
 const player={x:st.origin.x,y:0,z:st.origin.z+.92};
 let grip=buttons(),select=buttons(),trigger=buttons(),hands={left:{x:player.x-.7,y:.8,z:player.z-.5},right:{x:player.x+.7,y:.8,z:player.z-.5}},enabled=true;
 function step(n=1){let result;for(let i=0;i<n;i++){
  result=stepWorkshopControls(s,{dt:1/60,gripButtons:grip,selectButtons:select,trigger,enabled,hands,player,yaw:0});
  stepWorkshopPhysics(s,{dt:1/60,enabled,hands,yaw:0,bounds});
 }return result;}
 function set(o){({grip=grip,select=select,trigger=trigger,hands=hands,enabled=enabled}=o);return step();}
 step();
 return {s,st,p,step,set,player};
}
test('four stationary original mechanical displays each contain five modules',()=>{
 const m=simulate();const initial=allModules(m.s).map(p=>({...p.pos}));m.step(100);
 assert.equal(m.s.stations.length,4);assert.equal(initial.length,20);assert.deepEqual(allModules(m.s).map(p=>p.pos),initial);
});
test('grip toggle closes, stays active after release, and reopens on a second press',()=>{
 const m=simulate();const far={x:5,y:3,z:5};m.set({hands:{left:far,right:far},grip:buttons(true,false)});
 assert.equal(m.s.grip.left,true);assert.equal(m.s.grip.right,false);
 let r=m.set({grip:buttons()});assert.equal(r.grabs.left,true);m.step(20);assert.equal(m.s.grip.left,true);
 r=m.set({grip:buttons(true,false)});assert.equal(r.grabs.left,false);assert.equal(m.s.grip.left,false);
});
test('select and corresponding trigger detach only the pointed tool, not other modules',()=>{
 const m=simulate(),p=m.p('rightTool'),far={x:5,y:3,z:5};
 let r=m.set({hands:{left:far,right:{...p.pos}},select:buttons(false,true)});
 assert.equal(m.s.hold.right,p.id);assert.equal(r.blocked,true);assert.ok(workshopGripTarget(m.s,'right'));
 m.set({select:buttons(),trigger:buttons(true,false)});assert.equal(p.detached,false);
 m.set({trigger:buttons()});r=m.set({trigger:buttons(false,true)});
 assert.equal(p.detached,true);assert.equal(r.blocked,true);assert.equal(m.s.operations,1);assert.equal(m.st.parts.filter(p=>p.detached).length,1);
 assert.equal(workshopGripTarget(m.s,'right'),null);assert.match(workshopStatus(m.s,'right'),/holding/);
});
test('two distinct chassis modules require both hands and both triggers',()=>{
 const m=simulate(),a=m.p('base'),b=m.p('chassis');
 m.set({hands:{left:{...a.pos},right:{...b.pos}},grip:buttons(true,false)});
 m.set({grip:buttons()});m.set({grip:buttons(false,true)});m.set({grip:buttons(),trigger:buttons(true,false)});
 assert.equal(a.detached,false);assert.equal(b.detached,false);
 let r=m.set({trigger:buttons(true,true)});
 assert.equal(a.detached,true);assert.equal(b.detached,true);assert.equal(m.s.operations,1);assert.equal(r.blocked,true);
 assert.equal(m.p('sensor').detached,false);
});
test('release while a trigger remains held does not leak a movement input',()=>{
 const m=simulate(),p=m.p('rightTool');
 m.set({hands:{left:{x:5,y:3,z:5},right:{...p.pos}},grip:buttons(false,true)});
 m.set({grip:buttons(),trigger:buttons(false,true)});
 let r=m.set({grip:buttons(false,true)});assert.equal(r.blocked,true);assert.equal(m.s.grip.right,false);
 r=m.set({grip:buttons(),trigger:buttons()});assert.equal(r.blocked,false);
});
test('detached modules follow virtual hand and return after five seconds, releasing stale grips',()=>{
 const m=simulate(),p=m.p('leftTool'),start={...p.pos};m.set({hands:{left:start,right:{x:5,y:3,z:5}},select:buttons(true,false)});
 m.set({select:buttons(),trigger:buttons(true,false)});assert.equal(p.detached,true);
 m.set({trigger:buttons(),hands:{left:{...start,y:1.8},right:{x:5,y:3,z:5}}});assert.ok(p.pos.y>1.5);
 m.step(Math.ceil(RESET_SECONDS*60)+3);
 assert.equal(p.detached,false);assert.deepEqual(p.pos,start);assert.equal(m.s.hold.left,null);assert.equal(m.s.grip.left,false);
});
test('disconnection, mapping pause and reconnect cannot leave latched modules or generate a new grab',()=>{
 const m=simulate(),p=m.p('rightTool');m.set({hands:{left:{x:5,y:3,z:5},right:{...p.pos}},grip:buttons(false,true)});assert.ok(m.s.hold.right);
 m.set({enabled:false});assert.equal(m.s.hold.right,null);assert.equal(m.s.grip.right,false);
 m.set({enabled:true});assert.equal(m.s.hold.right,null);
});
test('a released loose module carries its current virtual velocity and remains inside the room',()=>{
 const m=simulate(),p=m.p('rightTool'),start={...p.pos};
 m.set({hands:{left:{x:5,y:3,z:5},right:start},select:buttons(false,true)});
 m.set({select:buttons(),trigger:buttons(false,true)});
 m.set({trigger:buttons(),hands:{left:{x:5,y:3,z:5},right:{...start,x:start.x+.23,y:start.y+.10}}});
 const x=p.pos.x;m.set({grip:buttons(false,true)});assert.equal(p.holder,null);
 m.step(12);assert.ok(p.pos.x>x);assert.ok(p.pos.x<=bounds.maxX-p.r);
});
