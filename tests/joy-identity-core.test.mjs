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

import {createQuickAcquire,quickAcquire,rejectEdgeComponents} from '../joy-identity-core.js';
test('blue and red controllers acquire independently anywhere on the camera image',()=>{
 const scan=createColorScanner(w,h),q=createQuickAcquire();
 let l=null,r=null;
 for(let i=0;i<7;i++){
  const a=frame();box(a,110+i*2,65,10,14,blue);box(a,25,22,14,18,red);
  const c=scan(a);l??=quickAcquire(q,'left',c);r??=quickAcquire(q,'right',c);
 }
 assert.ok(l&&l.x>.5);assert.equal(r,null,'static red object must not acquire');
 for(let i=0;i<7;i++){const a=frame();box(a,23+i*2,60,10,14,red);r??=quickAcquire(q,'right',scan(a));}
 assert.ok(r&&r.x<.5);
});
test('partially visible blobs at real image boundaries cannot drive motion',()=>{
 const scan=createColorScanner(w,h);
 const a=frame();box(a,0,30,10,14,blue);box(a,100,60,10,14,red);
 const cs=rejectEdgeComponents(scan(a));assert.equal(cs.length,1);assert.ok(cs[0].x>.5);
 const b=frame();box(b,22,20,10,14,blue);box(b,70,45,10,14,red);
 const clipped=rejectEdgeComponents(scan(b),{x:0,y:20/h,w:1,h:1-20/h});assert.equal(clipped.length,1);
});
test('separate standards-compliant Joy-Cons can map without a manual setup step',()=>{
 const l={key:'l',index:0,id:'Joy-Con (L) Gamepad',mapping:'standard',buttons:Array(17).fill({})},r={...l,key:'r',index:1,id:'Joy-Con (R) Gamepad'};
 const a=automaticTriggerAssignments([l,r]);assert.equal(a.left.key,'l');assert.equal(a.right.key,'r');
});
test('a moving controller can return on the far side after a long off-screen loss',()=>{
 const scan=createColorScanner(w,h),s=createIdentityState();
 let a=frame();box(a,18,50,10,15,red);let c=scan(a),marker=c[0];
 assert.ok(identifyController(s,'right',marker,c,0));
 for(let i=1;i<16;i++)assert.equal(identifyController(s,'right',marker,scan(frame()),i*33),null);
 let got=null;
 for(let i=16;i<23;i++){a=frame();box(a,125+(i-16)*2,54,10,15,red);got=identifyController(s,'right',marker,scan(a),i*33);}
 assert.ok(got&&got.x>.8);
});

import {controllerCandidates,tappedController} from '../joy-identity-core.js';
test('dim neon red/orange and blue/cyan shells are recognized as whole components',()=>{
 const scan=createColorScanner(w,h),a=frame();
 box(a,20,40,5,12,[103,136,154]);box(a,25,40,5,12,[91,127,183]); // shaded blue/cyan
 box(a,95,48,5,12,[149,79,61]);box(a,100,48,5,12,[166,82,99]); // orange/pink under white balance
 const c=scan(a);
 const [l]=controllerCandidates('left',c),[r]=controllerCandidates('right',c);
 assert.ok(l&&r);assert.ok(l.box.w>=9/w&&r.box.w>=9/w,'adjacent hues merge rather than fragment');
 assert.ok(l.area>.005&&r.area>.005);
});
test('a small visible distant controller can confirm with a held trigger and tiny stroke',()=>{
 const scan=createColorScanner(320,240),q=createQuickAcquire();
 const make=x=>{const a=new Uint8ClampedArray(320*240*4).fill(40);
 for(let j=108;j<114;j++)for(let i=x;i<x+3;i++)a.set([110,160,180,255],(j*320+i)*4);
 return a;};
 assert.equal(quickAcquire(q,'left',scan(make(95)),{pressed:true}),null);
 const found=quickAcquire(q,'left',scan(make(97)),{pressed:true});
 assert.ok(found);assert.ok(found.area<.0003);
});
test('holding a trigger cannot label stationary colored background as a controller',()=>{
 const scan=createColorScanner(w,h),q=createQuickAcquire();
 for(let i=0;i<35;i++){
  const a=box(frame(),45,32,12,20,red);
  assert.equal(quickAcquire(q,'right',scan(a),{pressed:true}),null);
 }
});
test('controller entering elsewhere takes precedence over a previously stationary patch',()=>{
 const scan=createColorScanner(w,h),q=createQuickAcquire();
 for(let i=0;i<5;i++)quickAcquire(q,'right',scan(box(frame(),10,10,24,22,red)),{pressed:true});
 let found=null;
 for(let i=0;i<7&&!found;i++){
  const a=frame();box(a,10,10,24,22,red);box(a,111-i*2,65,8,14,[170,72,52]);
  found=quickAcquire(q,'right',scan(a),{pressed:true});
 }
 assert.ok(found&&found.x>.55);
});
test('a tapped small marker chooses the component profile and not a distant object',()=>{
 const scan=createColorScanner(w,h),a=frame();box(a,15,40,3,5,blue);box(a,85,30,12,18,blue);
 const c=scan(a),picked=tappedController(c,16/w,42/h);
 assert.ok(picked&&picked.x<.2);
 assert.equal(tappedController(c,.5,.9),null);
});

import {markEdgeComponents,identifyControllers} from '../joy-identity-core.js';
test('an already locked controller remains a partial visual observation at the image edge',()=>{
 const scan=createColorScanner(w,h),s=createIdentityState();
 let a=box(frame(),9,45,12,16,blue),c=markEdgeComponents(scan(a)),m=c[0];assert.ok(identifyController(s,'left',m,c,0));
 a=box(frame(),0,45,11,16,blue);c=markEdgeComponents(scan(a));
 const edge=identifyController(s,'left',m,c,33);assert.ok(edge?.partial);
 assert.equal(edge.area,m.area);
});
test('a controller can recover far away after a single missed frame without waiting twelve frames',()=>{
 const scan=createColorScanner(w,h),s=createIdentityState();
 let c=scan(box(frame(),20,45,12,16,red)),m=c[0];assert.ok(identifyController(s,'right',m,c,0));
 assert.equal(identifyController(s,'right',m,scan(frame()),33),null);
 c=scan(box(frame(),115,55,12,16,red));assert.equal(identifyController(s,'right',m,c,66),null);
 c=scan(box(frame(),117,55,12,16,red));const recovery=identifyController(s,'right',m,c,99);assert.ok(recovery&&recovery.x>.7);
});
test('one component never belongs to both identities',()=>{
 const s=createIdentityState(),c={h:.55,s:.8,v:.8,area:.01,aspect:1.5,x:.5,y:.5,motion:.2,confidence:1,family:'left'};
 const m={left:{...c,h:.52},right:{...c,h:.61,family:'left'}};
 const r=identifyControllers(s,m,[c],0);assert.ok(r.left&&!r.right);
});

test('a same-color table just next to a known red controller cannot take over its identity',()=>{
 const scan=createColorScanner(w,h),state=createIdentityState();
 const image=(x)=>{const a=frame();box(a,76,55,15,15,red);if(x!==null)box(a,x,55,10,15,red);return a;};
 let c=scan(image(60)),marker=c.find(p=>p.x<.45);
 assert.ok(identifyController(state,'right',marker,c,0));
 for(let i=1;i<5;i++)assert.ok(identifyController(state,'right',marker,scan(image(60)),i*33));
 for(let i=5;i<20;i++)assert.equal(identifyController(state,'right',marker,scan(image(null)),i*33),null);
});
test('stationary red table remains background when camera pans and ZR is held',()=>{
 const scan=createColorScanner(w,h),q=createQuickAcquire();
 // Deterministic textured grayscale background (not a controller hue).
 function scene(offset,hand=null){
  const a=frame();
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const xx=x-offset,val=60+((Math.floor(xx/7)*37+Math.floor(y/9)*71+Math.floor(xx/13)*19+9000)%135+135)%135;
   a.set([val,val,val,255],(y*w+x)*4);
  }
  box(a,23+offset,32,22,17,[177,79,57]);
  if(hand!==null)box(a,hand,78,9,15,[218,57,47]);
  return a;
 }
 for(let i=0;i<8;i++){
  const c=scan(scene(i*3));
  assert.equal(quickAcquire(q,'right',c,{pressed:true}),null,'scene motion must not acquire table');
  if(i>=3)assert.ok(c.find(p=>p.family==='right').background);
 }
 let found=null;
 for(let i=0;i<7&&!found;i++){
  const c=scan(scene(21+i*2,115-i*3));
  found=quickAcquire(q,'right',c,{pressed:true});
 }
 assert.ok(found&&found.y>.6,'moving red Joy-Con should acquire even while the table moves with camera');
});
test('stationary red controller stays locked even when scanner labels it stationary',()=>{
 const scan=createColorScanner(w,h),state=createIdentityState();
 const a=box(frame(),90,55,10,15,red);let c=scan(a),m=c[0];
 for(let i=0;i<12;i++){c=scan(a);const got=identifyController(state,'right',m,c,i*33);assert.ok(got);}
});
test('a differently saturated reddish object cannot replace the red controller even if nearby and moving',()=>{
 const scan=createColorScanner(w,h),s=createIdentityState();
 let c=scan(box(frame(),72,55,10,16,[246,38,38])),m=c[0];assert.ok(identifyController(s,'right',m,c,0));
 for(let i=1;i<9;i++){
  c=scan(box(frame(),72+i,54,10,16,[160,111,102]));
  assert.equal(identifyController(s,'right',m,c,i*33),null);
 }
});
