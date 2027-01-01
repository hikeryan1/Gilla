import {createFacility,createWalker,stepWalker,zoneAt} from './facility-core.js?v=2';
import {createFacilityView} from './facility-view.js?v=2';
import {readGamepads} from './controller-test-core.js';
import {CONTROLS,defaultBindings,matchingDevice,axisValue,learnBinding,stickVector} from './joy-pad-core.js?v=3';
import {attachGameFullscreen} from './fullscreen-core.js';
const $=id=>document.getElementById(id),el=$('facility'),panel=$('settings-panel'),keys=new Set();
const activeControls=CONTROLS.filter(c=>['leftX','leftY','rightX','rightY','push','climbLeft'].includes(c.name));
const crouchControl={name:'crouch',side:'right',kind:'button',index:0,label:'B · Crouch'};
const controls=[...activeControls,crouchControl];
const labels={leftX:'Left stick →',leftY:'Left stick ↑',rightX:'Right stick →',rightY:'Right stick ↑',push:'ZL · Sprint',climbLeft:'L · Flashlight',crouch:'B · Crouch'};
let saved={};try{saved=JSON.parse(localStorage.getItem('sector-zero-pad-v1')||localStorage.getItem('gilla-pad-v2')||'{}')||{};}catch{}
const save=()=>{try{localStorage.setItem('sector-zero-pad-v1',JSON.stringify(saved));}catch{}};
const poll=()=>{try{return readGamepads(navigator.getGamepads?.()||[]);}catch{return [];}};
const pressed=b=>!!b?.pressed||b?.value>=.65;
const paired=d=>/joy-con\s*\(l\/r\).*extended gamepad/i.test(d.id)||d.mapping==='standard'&&d.axes.length>=4&&!/joy-con\s*\([lr]\)/i.test(d.id);
function bindings(devices){
 const b=defaultBindings(devices,saved);
 if(matchingDevice(devices,saved.crouch))b.crouch=saved.crouch;
 else {const d=devices.find(d=>paired(d)&&d.buttons[0]);if(d)b.crouch={kind:'button',index:0,id:d.id,key:d.key};}
 return Object.fromEntries(controls.filter(c=>b[c.name]).map(c=>[c.name,b[c.name]]));
}
const value=(d,b)=>!b||!d?0:b.kind==='axis'?axisValue(d.axes[b.index],b):Number(pressed(d.buttons[b.index]));
let mapping=null,baseline=[],previous=[],waitUntil=0,neutral=false,flashlight=true,lastFlash=false;
const rows={};
for(const c of controls){
 const row=document.createElement('div');row.className='map-row';const span=document.createElement('span'),label=document.createElement('b'),status=document.createElement('small'),button=document.createElement('button');
 label.textContent=labels[c.name];status.textContent='Waiting';span.append(label,status);button.textContent='Map';button.onclick=()=>{
  const ds=poll();if(!ds.length){$('map-status').textContent='Pair the Joy-Cons and press a button first.';return;}
  mapping=c;baseline=previous=ds;waitUntil=performance.now()+250;neutral=true;$('cancel-map').hidden=false;
  $('map-status').textContent='Release buttons and center the sticks, then '+(c.kind==='axis'?'move ':'press ')+labels[c.name]+'.';
 };row.append(span,button);$('map-list').append(row);rows[c.name]={status,button};
}
function cancelMap(){mapping=null;neutral=false;$('cancel-map').hidden=true;}
$('cancel-map').onclick=()=>{cancelMap();$('map-status').textContent='Mapping canceled.';};
$('reset-map').onclick=()=>{saved={};save();cancelMap();$('map-status').textContent='Default mappings restored.';};
function setFlash(v){flashlight=v;$('flashlight').setAttribute('aria-pressed',String(v));$('flashlight').innerHTML=(v?'Flashlight on':'Flashlight off')+' <kbd>L</kbd>';}
$('flashlight').onclick=()=>setFlash(!flashlight);
let movingTouch={x:0,y:0},lookingTouch={x:0,y:0},runTouch=false,crouchTouch=false;
function joystick(node,state){
 let pointer=null;
 const reset=()=>{pointer=null;state.x=state.y=0;node.firstElementChild.style.transform='translate(-50%,-50%)';};
 function move(e){if(pointer!==e.pointerId)return;const b=node.getBoundingClientRect(),radius=b.width*.35,dx=(e.clientX-b.left-b.width/2)/radius,dy=(e.clientY-b.top-b.height/2)/radius,n=Math.max(1,Math.hypot(dx,dy));state.x=dx/n;state.y=-dy/n;node.firstElementChild.style.transform='translate(calc(-50% + '+state.x*radius+'px),calc(-50% + '+(-state.y*radius)+'px))';}
 node.addEventListener('pointerdown',e=>{if(pointer!==null)return;pointer=e.pointerId;node.setPointerCapture(pointer);move(e);e.preventDefault();});
 node.addEventListener('pointermove',move);node.addEventListener('pointerup',reset);node.addEventListener('pointercancel',reset);node.addEventListener('lostpointercapture',reset);return reset;
}
const resetMove=joystick($('move-stick'),movingTouch),resetLook=joystick($('look-stick'),lookingTouch);
function hold(id,fn){const node=$(id);node.addEventListener('pointerdown',e=>{node.setPointerCapture(e.pointerId);fn(true);e.preventDefault();});for(const event of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(event,()=>fn(false));}
hold('touch-run',v=>runTouch=v);hold('touch-crouch',v=>crouchTouch=v);
function resetInputs(){keys.clear();resetMove();resetLook();runTouch=crouchTouch=false;}
let touchExplicit=false,autoHidden=false;const touch=$('touch-enabled');touch.checked=matchMedia('(pointer:coarse)').matches;function syncTouch(){$('touch-layer').hidden=!touch.checked;resetMove();resetLook();}touch.onchange=()=>{touchExplicit=true;syncTouch();};syncTouch();
function openSettings(show){panel.hidden=!show;resetInputs();if(!show)cancelMap();}
$('settings').onclick=()=>openSettings(panel.hidden);$('close-settings').onclick=()=>openSettings(false);
window.addEventListener('keydown',e=>{
 if(['INPUT','SELECT','BUTTON','TEXTAREA'].includes(e.target.tagName)&&!panel.hidden)return;
 if(e.code==='Escape'){if(!panel.hidden)openSettings(false);return;}
 if(!panel.hidden)return;
 if(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight','KeyC','KeyF'].includes(e.code))e.preventDefault();
 if(e.code==='KeyF'&&!e.repeat)setFlash(!flashlight);
 keys.add(e.code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',resetInputs);
document.addEventListener('visibilitychange',resetInputs);
const has=k=>Number(keys.has(k));
const layout=createFacility();let walker=createWalker(layout);
$('return-spawn').onclick=()=>{walker=createWalker(layout);resetInputs();openSettings(false);};
// Optional non-musical machine hum and ventilation ambience.
let audio=null;
$('ambient').onchange=async()=>{
 try{
  if(!audio){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Unavailable');
   const ctx=new AC(),volume=ctx.createGain();volume.gain.value=0;volume.connect(ctx.destination);
   const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),samples=buffer.getChannelData(0);let prev=0;
   for(let i=0;i<samples.length;i++){prev=(prev+(Math.random()*2-1)*.035)/1.035;samples[i]=prev*3;}
   const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=380;source.connect(filter).connect(volume);source.start();
   const hum=ctx.createOscillator(),gain=ctx.createGain();hum.type='sine';hum.frequency.value=57;gain.gain.value=.055;hum.connect(gain).connect(volume);hum.start();audio={ctx,volume};
  }
  await audio.ctx.resume();audio.volume.gain.setTargetAtTime($('ambient').checked?.19:0,audio.ctx.currentTime,.18);
 }catch{$('ambient').checked=false;}
};
document.addEventListener('visibilitychange',()=>{if(audio){if(document.hidden)audio.ctx.suspend();else if($('ambient').checked)audio.ctx.resume();}});
async function start(){
 const T=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
 const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
 renderer.domElement.setAttribute('aria-label','First-person underground facility');el.prepend(renderer.domElement);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(72,1,.06,80);camera.rotation.order='YXZ';
 const view=createFacilityView(T,scene,layout);
 function resize(){const q=$('quality').value,ratio=q==='low'?.72:q==='high'?1.5:1.0;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,ratio));renderer.setSize(el.clientWidth,el.clientHeight,false);camera.aspect=el.clientWidth/Math.max(1,el.clientHeight);camera.updateProjectionMatrix();}
 window.addEventListener('resize',resize);new ResizeObserver(resize).observe(el);$('quality').onchange=resize;
 attachGameFullscreen({panel:el,button:$('fullscreen'),onResize:resize});resize();
 let drag=null;
 renderer.domElement.addEventListener('pointerdown',e=>{if(!panel.hidden)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);});
 renderer.domElement.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId||!panel.hidden)return;const sensitivity=Number($('sensitivity').value);walker.yaw-=(e.clientX-drag.x)*.004*sensitivity;walker.pitch=Math.max(-1.44,Math.min(1.44,walker.pitch-(e.clientY-drag.y)*.004*sensitivity));drag.x=e.clientX;drag.y=e.clientY;});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(event,()=>drag=null);
 let last=performance.now(),lastUI=-1e4,frame=0,lastZone=null;
 function tick(now){
  const dt=Math.min(.15,Math.max(0,(now-last)/1000));last=now;const devices=poll();
  if(mapping){
   if(!devices.length){neutral=true;waitUntil=now+250;previous=baseline=[];}
   else if(neutral&&now>=waitUntil&&devices.every(d=>d.buttons.every(b=>!pressed(b)))){baseline=previous=devices;neutral=false;$('map-status').textContent='Now '+(mapping.kind==='axis'?'move ':'press ')+labels[mapping.name]+'.';}
   else if(!neutral){const known=bindings(devices);delete known[mapping.name];const b=learnBinding(mapping,baseline,previous,devices,known);if(b){saved[mapping.name]=b;save();$('map-status').textContent=labels[mapping.name]+' mapped.';cancelMap();}}
  }
  const b=bindings(devices),values={};for(const c of controls)values[c.name]=value(matchingDevice(devices,b[c.name]),b[c.name]);
  const left=stickVector({available:!!b.leftX&&!!b.leftY,x:values.leftX,y:values.leftY},.17),right=stickVector({available:!!b.rightX&&!!b.rightY,x:values.rightX,y:values.rightY},.15);
  const paused=!panel.hidden||!!mapping||document.hidden,flash=!!values.climbLeft;
  if(!paused&&flash&&!lastFlash)setFlash(!flashlight);lastFlash=flash;
  const sensitivity=Number($('sensitivity').value);
  let distance=0;
  if(paused){walker.vx=walker.vz=0;}else{
   const input={x:left.x+movingTouch.x+has('KeyD')-has('KeyA'),forward:left.y+movingTouch.y+has('KeyW')-has('KeyS'),lookX:right.x+lookingTouch.x+has('ArrowRight')-has('ArrowLeft'),lookY:right.y+lookingTouch.y+has('ArrowUp')-has('ArrowDown'),sensitivity,sprint:!!values.push||runTouch||keys.has('ShiftLeft')||keys.has('ShiftRight'),crouch:!!values.crouch||crouchTouch||keys.has('KeyC')};const steps=Math.max(1,Math.ceil(dt/.05));for(let i=0;i<steps;i++)distance+=stepWalker(layout,walker,input,dt/steps);
  }
  camera.position.set(walker.x,walker.eye+(!$('motion').checked&&distance>.001?Math.sin(walker.bob)*.022:0),walker.z);
  camera.rotation.set(walker.pitch,walker.yaw,0,'YXZ');camera.updateMatrixWorld();
  view.update(camera,now/1000,flashlight);renderer.render(scene,camera);
  const zone=zoneAt(walker.x,walker.z);if(zone&&zone!==lastZone){$('zone-title').textContent=zone.name;$('zone-code').textContent=zone.code;lastZone=zone;}
  if(now-lastUI>250){
   const ready=!!b.leftX&&!!b.leftY&&!!b.rightX&&!!b.rightY;
   if(ready&&!touchExplicit&&!autoHidden){autoHidden=true;touch.checked=false;syncTouch();}else if(!ready&&autoHidden&&!touchExplicit){autoHidden=false;touch.checked=matchMedia('(pointer:coarse)').matches;syncTouch();}
   $('controller-status').textContent=ready?'Joy-Cons ready':devices.length?'Controller detected · map missing sticks':'Joy-Cons: press a button to connect';
   for(const c of controls){const row=rows[c.name],bind=b[c.name];row.status.textContent=bind?(c.kind==='axis'?'Axis '+bind.index+' · '+values[c.name].toFixed(2):'Button '+bind.index+(values[c.name]?' · pressed':'')):'Not mapped';row.button.disabled=!!mapping;row.button.textContent=mapping?.name===c.name?'Mapping…':'Map';}
   lastUI=now;
  }
  previous=devices;frame=requestAnimationFrame(tick);
 }
 $('loading').hidden=true;frame=requestAnimationFrame(tick);
 window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);resetInputs();});
 window.addEventListener('pageshow',e=>{if(e.persisted){last=performance.now();frame=requestAnimationFrame(tick);}});
}
start().catch(e=>{console.error(e);$('loading').querySelector('strong').textContent='FACILITY NOT LOADED';$('loading').querySelector('span').textContent='Reload the page with WebGL enabled and an internet connection.';});
