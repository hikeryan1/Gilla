import test from 'node:test';
import assert from 'node:assert/strict';
import {TAGS} from '../joy-apriltag-core.js';
test('live AprilTag mode identifies both controllers independently, keeps Bluetooth, and reacquires',async()=>{
 let now=1000,raf,poll,rgba,serial=0,opens=0;
 Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>now}});
 const els={},ctx=new Proxy({getImageData:()=>({data:rgba})},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
 const get=id=>els[id]??=(id==='video'?{
  readyState:2,videoWidth:640,videoHeight:480,currentTime:0,paused:true,getVideoPlaybackQuality:()=>({totalVideoFrames:serial}),async play(){this.paused=false;},pause(){this.paused=true;}
 }:{textContent:'',classList:{toggle(){},contains(){return false}},getContext:()=>ctx,getBoundingClientRect:()=>({top:10,bottom:20}),addEventListener(){},setAttribute(){}});
 get('tracking-mode').value='tag';
 globalThis.document={createElement:()=>({getContext:()=>ctx}),getElementById:id=>['room-view','room-setup','live-camera-dock'].includes(id)?null:get(id),body:{classList:{contains:()=>false}}};
 globalThis.window={innerHeight:0,addEventListener(){}};
 globalThis.requestAnimationFrame=f=>{raf=f;return 1;};globalThis.cancelAnimationFrame=()=>{};
 globalThis.setInterval=f=>{poll=f;return 42;};globalThis.clearInterval=()=>{poll=null;};
 globalThis.localStorage={getItem:()=>null,setItem(){}};
 const track={getSettings:()=>({facingMode:'user'}),addEventListener(){},stop(){}};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
  mediaDevices:{getUserMedia:async()=>{opens++;return {getTracks:()=>[track],getVideoTracks:()=>[track]};}},
  getGamepads:()=>[{id:'Joy-Con (L/R) Extended Gamepad',index:0,connected:true,buttons:Array.from({length:17},(_,i)=>({pressed:i===7,value:i===7?1:0})),axes:[]}]
 }});
 function image(l,r){
  rgba=new Uint8ClampedArray(640*480*4);for(let j=0;j<rgba.length;j+=4)rgba.set([174,90,70,255],j);
  for(const [x,tag,y] of [[l,TAGS.left,230],[r,TAGS.right,100]]){
   if(x===null)continue;for(let j=0;j<8;j++)for(let i=0;i<8;i++)for(let dy=0;dy<5;dy++)for(let dx=0;dx<5;dx++){
    const v=tag.rows[j][i]==='1'?235:12;rgba.set([v,v,v,255],((y+j*5+dy)*640+x+i*5+dx)*4);
   }
  }
 }
 function advance(){now+=100;serial++;poll?.();raf?.(now);}
 image(410,100);await import('../joy-motion.js?runtime-tag-test');await get('start').onclick();await Promise.resolve();
 advance();advance();assert.equal(get('left-status').textContent,'Tracking tag 0');assert.equal(get('right-status').textContent,'Tracking tag 1');assert.equal(get('right-trigger').textContent,'ZR pressed');
 image(410,null);advance();assert.equal(get('right-status').textContent,'Holding pose · reacquiring');assert.equal(get('left-status').textContent,'Tracking tag 0');
 image(120,470);advance();assert.equal(get('right-status').textContent,'Tracking tag 1');assert.equal(get('left-status').textContent,'Tracking tag 0');
 assert.equal(opens,1);get('stop').onclick();assert.equal(poll,null);
});
