import test from 'node:test';
import assert from 'node:assert/strict';
import {createColorScanner,createAutoCalibration,autoCalibrationStep,createIdentityState,identifyController,automaticTriggerAssignments} from '../joy-identity-core.js';
const w=160,h=120,blue=[24,140,240],red=[242,43,35];
const frame=()=>{const a=new Uint8ClampedArray(w*h*4);for(let i=0;i<a.length;i+=4)a.set([40,40,40,255],i);return a};
function box(a,x,y,bw,bh,c){for(let j=y;j<y+bh;j++)for(let i=x;i<x+bw;i++)a.set([...c,255],(j*w+i)*4);return a}
test('automatically calibrates two differently colored moving controllers, ignoring static patches',()=>{
 const scan=createColorScanner(w,h),state=createAutoCalibration();let p;
 for(let i=0;i<12;i++){
  const a=frame();box(a,15,20,23,20,red); // fixed red distractor
  box(a,35+i%8,48,10,16,blue);box(a,99+i%8,60,10,16,red);
  p=autoCalibrationStep(state,scan(a),'environment');
 }
 assert.equal(p.complete,true);assert.ok(state.done.left.x<.47&&state.done.right.x>.53);
 assert.ok(state.done.right.area<.02);
});
test('static objects never satisfy automatic movement calibration',()=>{
 const scan=createColorScanner(w,h),s=createAutoCalibration();let r;
 for(let i=0;i<16;i++){const a=frame();box(a,28,40,12,14,blue);box(a,110,40,12,14,red);r=autoCalibrationStep(s,scan(a),'environment');}
 assert.equal(r.complete,false);
});
test('same red background object cannot replace a temporarily hidden controller',()=>{
 const scan=createColorScanner(w,h),s=createIdentityState();
 let a=frame();box(a,110,24,16,18,red);box(a,35,50,10,15,red);let c=scan(a);
 const profile={...c.find(p=>p.x<.5),profile:true};
 let got=identifyController(s,'right',profile,c,0);assert.ok(got&&got.x<.5);
 a=frame();box(a,110,24,16,18,red);c=scan(a);
 for(let i=1;i<25;i++){got=identifyController(s,'right',profile,scan(a),i*33);assert.equal(got,null);}
});
test('crossing distinct colors remains separate',()=>{
 const scan=createColorScanner(w,h),s=createIdentityState();let p;
 let a=frame();box(a,55,38,10,14,blue);box(a,91,62,10,14,red);p=scan(a);
 const l=p.find(c=>c.x<.5),r=p.find(c=>c.x>.5);assert.ok(identifyController(s,'left',l,p,0));assert.ok(identifyController(s,'right',r,p,0));
 for(let i=1;i<=6;i++){a=frame();box(a,55+i*7,38,10,14,blue);box(a,91-i*7,62,10,14,red);p=scan(a);
  const ll=identifyController(s,'left',l,p,i*33),rr=identifyController(s,'right',r,p,i*33);assert.ok(ll&&rr);if(i===6)assert.ok(ll.x>rr.x);}
});
test('known verified paired Joy-Con automatically maps correct buttons, does not guess unknown layout',()=>{
 const d={key:'0|Joy-Con (L/R) Extended Gamepad',index:0,id:'Joy-Con (L/R) Extended Gamepad',buttons:Array(17).fill({})};
 const a=automaticTriggerAssignments([d]);assert.equal(a.left.button,6);assert.equal(a.right.button,7);
 assert.deepEqual(automaticTriggerAssignments([{...d,id:'Joy-Con (R) Gamepad'}]),{});
});
