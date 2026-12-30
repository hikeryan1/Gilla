import test from 'node:test';
import assert from 'node:assert/strict';
import {createJoystick,updateJoystick,consumeJoystick} from '../joystick-core.js';
const p=(x=.5,y=.5,circle=true)=>({x,y,circle,scale:.4});
function arm(s){updateJoystick(s,[p(),null],0,0);updateJoystick(s,[p(),null],35,35);}
test('joystick does not rotate at activation; sustained displacement turns continuously',()=>{
 const s=createJoystick();arm(s);assert.equal(s.owner,0);assert.equal(consumeJoystick(s,35,.016).yaw,0);
 let angle=0;for(let t=75;t<2500;t+=40){updateJoystick(s,[p(.72),null],t,t);angle+=consumeJoystick(s,t,.04).yaw;}
 assert.ok(angle>6.28);
});
test('neutral, opening circle, held object, or stale packets stop immediately',()=>{
 const s=createJoystick();arm(s);updateJoystick(s,[p(.7),null],75,75);assert.ok(consumeJoystick(s,75,.04).yaw>0);
 updateJoystick(s,[p(),null],110,110);assert.equal(consumeJoystick(s,110,.04).yaw,0);
 updateJoystick(s,[p(.7),null],150,150);updateJoystick(s,[p(.7,.5,false),null],180,180);assert.equal(consumeJoystick(s,180,.04).yaw,0);
 updateJoystick(s,[p(),null],240,240);updateJoystick(s,[p(),null],280,280);updateJoystick(s,[p(.7),null],320,320);assert.equal(consumeJoystick(s,700,.04).yaw,0);
});
test('only one hand can activate, and the other hand cannot steal an active joystick',()=>{
 const s=createJoystick();updateJoystick(s,[p(),p()],0,0);updateJoystick(s,[p(),p()],40,40);assert.equal(s.owner,null);
 updateJoystick(s,[null,p()],80,80);updateJoystick(s,[null,p()],120,120);assert.equal(s.owner,1);
 updateJoystick(s,[p(.8),p(.5,.3)],160,160);assert.equal(s.owner,1);assert.ok(consumeJoystick(s,160,.04).pitch>0);
});
