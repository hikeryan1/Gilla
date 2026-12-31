import test from 'node:test';
import assert from 'node:assert/strict';

test('real tracking runtime processes changing video pixels with currentTime frozen at zero and reconnects after a stall',async()=>{
 let now=1000,raf=null,poll=null,rgba,button=7,opens=0,stops=0,plays=0;
 Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});
 const els={};
 const ctx=new Proxy({getImageData:()=>({data:rgba})},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
 const get=id=>els[id]??=(id==='video'?{
  readyState:2,videoWidth:320,videoHeight:240,currentTime:0,paused:true,
  getVideoPlaybackQuality:()=>({totalVideoFrames:0}),
  async play(){plays++;this.paused=false;},pause(){this.paused=true;}
 }:{textContent:'',classList:{toggle(){},contains(){return false}},getContext:()=>ctx,getBoundingClientRect:()=>({top:10,bottom:20}),addEventListener(){},setAttribute(){}});
 globalThis.document={createElement:()=>({getContext:()=>ctx}),getElementById:id=>['room-view','room-setup','live-camera-dock'].includes(id)?null:get(id),body:{classList:{contains:()=>false}}};
 globalThis.window={innerHeight:0,addEventListener(){}};
 globalThis.requestAnimationFrame=f=>{raf=f;return 1;};globalThis.cancelAnimationFrame=()=>{};
 globalThis.setInterval=f=>{poll=f;return 42;};globalThis.clearInterval=()=>{poll=null;};
 globalThis.localStorage={getItem:()=>null,setItem(){}};
 const track={getSettings:()=>({facingMode:'user'}),addEventListener(){},stop(){stops++;}};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
  mediaDevices:{getUserMedia:async()=>{opens++;return {getTracks:()=>[track],getVideoTracks:()=>[track]};}},
  getGamepads:()=>[{id:'Joy-Con (L/R) Extended Gamepad',index:0,connected:true,buttons:Array.from({length:17},(_,i)=>({pressed:i===button,value:i===button?1:0})),axes:[]}]
 }});
 function image(redx,bluex){
  rgba=new Uint8ClampedArray(320*240*4);for(let j=0;j<rgba.length;j+=4)rgba.set([42,42,42,255],j);
  const box=(x,y,c)=>{for(let j=y;j<y+12;j++)for(let i=x;i<x+5;i++)rgba.set([...c,255],(j*320+i)*4);};
  box(redx,88,[160,83,67]);box(bluex,130,[95,138,166]);box(250,35,[240,41,31]);
 }
 function advance(ms=100){now+=ms;poll?.();raf?.(now);}
 image(100,190);await import('../joy-motion.js?runtime-camera-test');await get('start').onclick();await Promise.resolve();
 for(let i=0;i<5;i++)advance();
 assert.equal(get('right-status').textContent,'Color found · confirm');
 assert.equal(get('right-trigger').textContent,'ZR pressed');
 for(let i=0;i<5;i++){image(100+i*3,190);advance();}
 assert.match(get('right-status').textContent,/Tracking/);
 button=6;
 for(let i=0;i<5;i++){image(112,190+i*3);advance();}
 assert.match(get('left-status').textContent,/Tracking/);
 assert.match(get('right-status').textContent,/Tracking/);
 assert.match(get('camera-status').textContent,/LIVE/);
 assert.equal(get('video').currentTime,0);
 // Freeze image: tracking must stop, while gamepad input remains available.
 advance(1000);
 assert.match(get('camera-status').textContent,/video frozen/);
 assert.doesNotMatch(get('left-status').textContent,/^Tracking/);
 assert.equal(get('left-trigger').textContent,'ZL pressed');
 // One reattachment of the already authorized stream; no extra getUserMedia.
 advance(2100);await Promise.resolve();
 assert.ok(plays>=2);assert.equal(opens,1);
 image(114,206);advance();
 assert.match(get('camera-status').textContent,/LIVE/);
 // Re-identifying red leaves the camera and blue lock intact.
 get('find-red').onclick();button=7;
 for(let i=0;i<7;i++){image(114+i*3,206);advance();}
 assert.match(get('right-status').textContent,/Tracking/);
 assert.match(get('left-status').textContent,/Tracking/);
 assert.equal(opens,1);
 // Explicit restart obtains a new stream; stop frees camera and sampling timer.
 await get('auto-calibrate').onclick();await Promise.resolve();assert.equal(opens,2);
 get('stop').onclick();assert.equal(poll,null);assert.equal(stops,2);
});
