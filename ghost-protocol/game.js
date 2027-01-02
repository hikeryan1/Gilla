import * as THREE from 'three';
import {buildHotel} from './hotel.js?v=1';
import {createCharacter} from './character.js?v=1';
import {move,movement,lerp,clamp,yawTo,nearestInteract,cameraSafeDistance} from './physics.js?v=1';
const $=id=>document.getElementById(id);
const viewport=$('viewport'),hud=$('hud'),load=$('loading'),status=$('load-status');
const touch=matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0;
let quality='Balanced',autoQuality=true,slowWindows=0;
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance',alpha:false});
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.setClearColor(0xaaa08d);
viewport.appendChild(renderer.domElement);renderer.domElement.setAttribute('aria-label','Interactive 3D Grand Aurelia hotel');
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(62,1,.08,130);
const nextFrame=()=>new Promise(res=>requestAnimationFrame(res));
status.textContent='Constructing architecture and furniture…';await nextFrame();await nextFrame();
const hotel=buildHotel(scene,quality);
status.textContent='Preparing characters and lighting…';await nextFrame();
const player=createCharacter();scene.add(player.root);
const pos={x:0,z:17.8};player.root.position.set(pos.x,.045,pos.z);let yaw=0,pitch=.20,heading=0,viewMode='third',speed=0;
const guests=[
 {x:-3.8,z:-19.3,way:[],suit:0x4b3a2e,skin:0xb68262,hair:0x2e251d,yaw:Math.PI},
 {x:4.2,z:-19.3,way:[],suit:0x394346,skin:0xe0b092,hair:0x5d4131,yaw:Math.PI},
 {x:-3.3,z:15,way:[[-3.3,15],[-3.3,1],[-4,-12],[-5,-14],[-4,-3]],suit:0x70604c,skin:0x9a644d,hair:0x25221e,yaw:0},
 {x:3.8,z:4.5,way:[[3.8,4.5],[4.5,13.5],[4.5,18],[3.6,10],[3.6,-10]],suit:0x465050,skin:0xd5a889,hair:0x49362b,yaw:0},
];
for(const guest of guests){guest.model=createCharacter(guest);guest.model.root.position.set(guest.x,.045,guest.z);guest.index=guest.way.length>1?1:0;guest.wait=0;guest.model.root.rotation.y=guest.yaw;scene.add(guest.model.root);}
const controls={keys:new Set(),stickX:0,stickY:0,run:false,drag:null,stickId:null};let prompt=null,noticeTimer=0,gamepadWasA=false,gamepadActive=false;
function notify(message){$('notice').textContent=message;$('notice').hidden=false;noticeTimer=3.8;}
function interact(){if(prompt)notify(prompt.message);else notify('Move closer to reception or an elevator to interact.');}
function toggleView(){viewMode=viewMode==='third'?'first':'third';$('camera').textContent=viewMode==='third'?'Third person':'First person';player.root.visible=viewMode==='third';}
function setQuality(q){quality=q;$('quality').textContent=q;renderer.setPixelRatio(Math.min(devicePixelRatio||1,q==='High'?1.7:q==='Balanced'?1.0:.65));const size=q==='High'?2048:q==='Balanced'?1024:512;hotel.key.shadow.mapSize.set(size,size);if(hotel.key.shadow.map){hotel.key.shadow.map.dispose();hotel.key.shadow.map=null;}renderer.shadowMap.enabled=q!=='Low';renderer.setSize(viewport.clientWidth,viewport.clientHeight,false);}
function resize(){const w=viewport.clientWidth,h=viewport.clientHeight;camera.aspect=w/Math.max(1,h);camera.updateProjectionMatrix();renderer.setSize(w,h,false);}
setQuality(quality);resize();window.addEventListener('resize',resize);
$('camera').onclick=toggleView;$('quality').onclick=()=>{autoQuality=false;setQuality(quality==='High'?'Balanced':quality==='Balanced'?'Low':'High');};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if($('game').requestFullscreen)await $('game').requestFullscreen();else notify('Your browser already uses the available screen.');}catch{notify('Full screen is not available in this browser.');}};
document.addEventListener('fullscreenchange',resize);
$('touch').hidden=!touch;
$('action').onclick=interact;
$('run').addEventListener('pointerdown',e=>{controls.run=true;e.currentTarget.setPointerCapture(e.pointerId);});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])$('run').addEventListener(ev,()=>{controls.run=false;});
const stick=$('stick'),knob=$('knob');
function stickMove(e){const r=stick.getBoundingClientRect(),max=r.width*.34;let x=(e.clientX-r.left-r.width/2)/max,y=(e.clientY-r.top-r.height/2)/max;const l=Math.max(1,Math.hypot(x,y));controls.stickX=x/l;controls.stickY=-y/l;knob.style.transform='translate('+controls.stickX*max+'px,'+(-controls.stickY*max)+'px)';}
stick.addEventListener('pointerdown',e=>{e.preventDefault();controls.stickId=e.pointerId;stick.setPointerCapture(e.pointerId);stickMove(e);});
stick.addEventListener('pointermove',e=>{if(controls.stickId===e.pointerId)stickMove(e);});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(ev,e=>{if(controls.stickId===e.pointerId){controls.stickId=null;controls.stickX=controls.stickY=0;knob.style.transform='';}});
renderer.domElement.addEventListener('pointerdown',e=>{controls.drag={id:e.pointerId,x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);});
renderer.domElement.addEventListener('pointermove',e=>{const a=controls.drag;if(!a||a.id!==e.pointerId)return;yaw-=(e.clientX-a.x)*.005;pitch=clamp(pitch+(e.clientY-a.y)*.004,-.25,.68);a.x=e.clientX;a.y=e.clientY;});
for(let e of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(e,()=>controls.drag=null);
window.addEventListener('keydown',e=>{
 if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight','KeyE','KeyV'].includes(e.code))e.preventDefault();
 controls.keys.add(e.code);if(!e.repeat&&e.code==='KeyE')interact();if(!e.repeat&&e.code==='KeyV')toggleView();
});
window.addEventListener('keyup',e=>controls.keys.delete(e.code));window.addEventListener('blur',()=>{controls.keys.clear();controls.run=false;controls.stickX=controls.stickY=0;});
const held=(...k)=>k.some(x=>controls.keys.has(x));
function pad(){try{return Array.from(navigator.getGamepads?.()??[]).find(p=>p&&p.connected)??null;}catch{return null;}}
const dead=x=>Math.abs(x||0)<.13?0:(x-Math.sign(x)*.13)/.87;
const target=new THREE.Vector3(),desiredCamera=new THREE.Vector3(),cam=new THREE.Vector3(0,2.45,22.7),dir=new THREE.Vector3(),lookTarget=new THREE.Vector3();
let t0=performance.now(),lastFps=t0,frames=0,elapsed=0,ready=false;
function guestStep(g,dt){
 let v=0,look=0;
 if(g.way.length&&g.wait<=0){const [x,z]=g.way[g.index],dist=Math.hypot(x-g.x,z-g.z);if(dist<.25){g.index=(g.index+1)%g.way.length;g.wait=.5+Math.random()*1.8;}else{let a=Math.atan2(-(x-g.x),-(z-g.z));g.yaw=yawTo(g.yaw,a,Math.min(1,dt*5));v=1.35;move(g,Math.sin(-g.yaw)*v*dt,-Math.cos(g.yaw)*v*dt,.30,hotel.obstacles);}}
 else {g.wait-=dt;look=Math.sin(elapsed*.35+g.x)*.18;}
 g.model.root.position.set(g.x,.045,g.z);g.model.root.rotation.y=g.yaw;g.model.animate(dt,v,look);
}
function frame(now){
 const dt=clamp((now-t0)/1000,0,.045);t0=now;elapsed+=dt;
 let side=(held('KeyD')?1:0)-(held('KeyA')?1:0)+controls.stickX;
 let forward=(held('KeyW','ArrowUp')?1:0)-(held('KeyS','ArrowDown')?1:0)+controls.stickY;
 yaw+=((held('ArrowLeft')?1:0)-(held('ArrowRight')?1:0))*dt*1.8;
 let run=held('ShiftLeft','ShiftRight')||controls.run;
 const p=pad();if(p){const ax=dead(p.axes[0]),ay=dead(p.axes[1]);side+=ax;forward-=ay;yaw-=dead(p.axes[2])*dt*2.6;pitch=clamp(pitch+dead(p.axes[3])*dt*1.5,-.25,.68);run=run||!!p.buttons[10]?.pressed||!!p.buttons[7]?.pressed;
  const a=!!p.buttons[0]?.pressed;if(a&&!gamepadWasA)interact();gamepadWasA=a;if(!gamepadActive){gamepadActive=true;document.querySelector('.pad-hint').hidden=false;document.querySelector('.keyboard').hidden=true;}
 }
 const mag=Math.min(1,Math.hypot(side,forward)),m=movement(yaw,side,forward);
 const desiredSpeed=mag*(run?5.8:3.3);speed=lerp(speed,desiredSpeed,Math.min(1,dt*10));
 if(mag>.01){heading=yawTo(heading,Math.atan2(-m.x,-m.z),Math.min(1,dt*11));move(pos,m.x*speed*dt,m.z*speed*dt,.32,hotel.obstacles);}
 player.root.position.set(pos.x,.045,pos.z);player.root.rotation.y=heading;player.animate(dt,mag>0?speed:0);
 guests.forEach(g=>guestStep(g,dt));
 // Damped follow camera. Walls and furnishings constrain camera travel.
 target.set(pos.x,1.50,pos.z);
 dir.set(Math.sin(yaw),0,Math.cos(yaw));
 if(viewMode==='third'){
  const d=cameraSafeDistance(target,dir,4.2,hotel.obstacles);desiredCamera.set(pos.x+dir.x*d,1.64+Math.tan(pitch+.10)*d,pos.z+dir.z*d);
  cam.lerp(desiredCamera,1-Math.exp(-dt*14));lookTarget.copy(target);
 }else {desiredCamera.set(pos.x,1.72,pos.z);cam.lerp(desiredCamera,1-Math.exp(-dt*23));lookTarget.set(cam.x-dir.x*9,cam.y-Math.tan(pitch-.12)*9,cam.z-dir.z*9);}
 camera.position.copy(cam);camera.lookAt(lookTarget);
 prompt=nearestInteract(pos,hotel.interactions);$('prompt').hidden=!prompt;if(prompt)$('prompt-label').textContent=prompt.label;
 if(noticeTimer>0){noticeTimer-=dt;if(noticeTimer<=0)$('notice').hidden=true;}
 let area=pos.z<-12?'Reception':Math.abs(pos.x)>8?'Guest lounge':pos.z>11?'Entrance gallery':'Grand lobby';if($('location').textContent!==area)$('location').textContent=area;
 renderer.render(scene,camera);
 frames++;if(now-lastFps>1000){const fps=frames*1000/(now-lastFps);$('fps').textContent=Math.round(fps)+' FPS';frames=0;lastFps=now;if(autoQuality&&ready){slowWindows=fps<23?slowWindows+1:0;if(slowWindows>=2&&quality!=='Low'){setQuality(quality==='High'?'Balanced':'Low');slowWindows=0;}}}
 if(!ready){ready=true;load.hidden=true;hud.hidden=false;}
 requestAnimationFrame(frame);
}
console.info('Grand Aurelia ready',hotel.modelCount,'model parts in',hotel.batches,'static mesh batches');
requestAnimationFrame(frame);
