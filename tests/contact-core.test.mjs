import test from 'node:test';
import assert from 'node:assert/strict';
import {boxBounds,distanceToBox,moveContact,pushImpulse,rotatedHalf,updatePress} from '../contact-core.js';
const v=(x,y,z)=>({x,y,z});
test('fast wrist sweep cannot tunnel through a wall; it slides tangentially',()=>{
 const wall=boxBounds(v(0,0,0),v(.1,2,5));
 const r=moveContact(v(-2,0,0),v(2,1,0),.075,[wall]);
 assert.ok(r.point.x<-.175&&r.point.x>-.18);assert.ok(Math.abs(r.point.y-1)<.001);assert.equal(r.contacts.length,1);
});
test('stationary hand against a desk stops; moving away is immediately permitted',()=>{
 const desk=boxBounds(v(0,.8,0),v(1,.1,1));
 const r=moveContact(v(0,1.5,0),v(0,.2,0),.076,[desk]);
 assert.ok(r.point.y>.976&&r.point.y<.98);
 const a=moveContact(r.point,v(.25,1.4,0),.076,[desk]);
 assert.deepEqual(a.point,v(.25,1.4,0));assert.equal(a.contacts.length,0);
});
test('corner collision resolves both perpendicular walls',()=>{
 const boxes=[boxBounds(v(0,0,0),v(.1,2,5)),boxBounds(v(0,0,0),v(5,2,.1))];
 const r=moveContact(v(-1,0,-1),v(1,0,1),.07,boxes);
 assert.ok(r.point.x<-.17&&r.point.z<-.17);
});
test('a carried box is blocked above the table without shifting sideways',()=>{
 const table=boxBounds(v(0,.8,0),v(1,.1,1));
 const r=moveContact(v(0,1.4,0),v(0,.65,0),v(.2,.12,.3),[table]);
 assert.ok(r.point.y>1.02&&r.point.y<1.025);assert.equal(r.point.x,0);
});
test('a moving hand pushes a virtual prop, but stationary contact does not',()=>{
 const cube=boxBounds(v(0,0,0),v(.2,.2,.2),{name:'cube'});
 const hit=moveContact(v(-.7,0,0),v(.1,0,0),.075,[cube]).contacts[0];
 const impulse=pushImpulse(hit,1/60,1.2);
 assert.ok(impulse.x>0&&impulse.x<=2.8);assert.equal(impulse.y,0);
 assert.deepEqual(pushImpulse({into:0,normal:v(-1,0,0)},.016,1),v(0,0,0));
});
test('rotating a rectangular prop swaps conservative collision extents',()=>{
 const h=rotatedHalf(v(.2,.1,.4),{x:0,y:Math.SQRT1_2,z:0,w:Math.SQRT1_2});
 assert.ok(Math.abs(h.x-.4)<1e-8&&Math.abs(h.z-.2)<1e-8);
});
test('button press is edge-triggered with separation and cooldown',()=>{
 const s={};assert.equal(updatePress(s,.02,100),true);
 assert.equal(updatePress(s,.02,500),false);assert.equal(updatePress(s,.18,510),false);assert.equal(updatePress(s,.02,520),true);
});
test('distance uses object surface instead of its center',()=>{assert.ok(Math.abs(distanceToBox(v(.4,0,0),boxBounds(v(0,0,0),v(.3,.2,.2)))-.1)<1e-8)});
