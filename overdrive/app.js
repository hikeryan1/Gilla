import {createCar,stepCar,resetCar,shiftGear,ARENA,RAMPS,BLOCKS} from './drive-core.mjs';
import {createWorld} from './world.js';
import {createCarView} from './car-view.js';
import {readGamepads} from '../controller-test-core.js';
import {learnBinding,matchingDevice,axisValue} from '../joy-pad-core.js?v=3';
import {createDeviceLook,enableDeviceLook,updateDeviceLook,consumeDeviceLook,recenterDeviceLook,invalidateDeviceLook} from '../device-look-core.js';
const $=id=>document.getElementById(id),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const car=createCar(),keys=new Set(),look={yaw:0,pitch:0},sensor=createDeviceLook();
let T,renderer,scene,camera,carView,started=false,paused=false,cockpit=true,lighting=true,indicator='',toastUntil=0,drag=null;
const toast=message=>{$('toast').hidden=false;$('toast').textContent=message;toastUntil=performance.now()+2400;};
let soundContext,engineOsc,engineOsc2,engineFilter,engineGain;
function soundStart(){try{if(!soundContext){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;soundContext=new Audio();engineOsc=soundContext.createOscillator();engineOsc.type='sawtooth';engineOsc2=soundContext.createOscillator();engineOsc2.type='triangle';engineFilter=soundContext.createBiquadFilter();engineFilter.type='lowpass';engineFilter.Q.value=.85;engineGain=soundContext.createGain();engineGain.gain.value=0;engineOsc.connect(engineFilter);engineOsc2.connect(engineFilter);engineFilter.connect(engineGain);engineGain.connect(soundContext.destination);engineOsc.start();engineOsc2.start();}soundContext.resume().catch(()=>{});}catch{}}
function updateAudio(input){if(!soundContext)return;const t=soundContext.currentTime,on=started&&!paused&&car.engine&&$('sound').checked&&!document.hidden;let rpm=34+Math.min(76,Math.abs(car.forwardSpeed)*5.2/car.gear)+input.gas*23;engineOsc.frequency.setTargetAtTime(rpm,t,.05);engineOsc2.frequency.setTargetAtTime(rpm*2.02,t,.05);engineFilter.frequency.setTargetAtTime(130+rpm*4+input.gas*530,t,.07);engineGain.gain.setTargetAtTime(on?.025+input.gas*.028+(car.boosting?.018:0):0,t,.075);}
function horn(){if(!$('sound').checked)return;soundStart();if(!soundContext)return;let a=soundContext.createOscillator(),g=soundContext.createGain(),t=soundContext.currentTime;a.type='triangle';a.frequency.value=330;g.gain.setValueAtTime(.07,t);g.gain.exponentialRampToValueAtTime(.001,t+.25);a.connect(g);g.connect(soundContext.destination);a.start(t);a.stop(t+.26);}
const controls=[
 {name:'steer',label:'Left stick → · Steer',kind:'axis',side:'left',index:0,direction:1},
 {name:'shift',label:'Right stick ↑ · Shift',kind:'axis',side:'right',index:3,direction:-1},
 {name:'gas',label:'ZR · Accelerate',kind:'button',side:'right',index:7},
 {name:'brake',label:'ZL · Brake',kind:'button',side:'left',index:6},
 {name:'handbrake',label:'L · Drift',kind:'button',side:'left',index:4},
 {name:'boost',label:'R · Nitro',kind:'button',side:'right',index:5},
 {name:'horn',label:'A · Horn',kind:'button',side:'right',index:1,apple:0},
 {name:'recenter',label:'B · Recenter',kind:'button',side:'right',index:0,apple:1},
 {name:'camera',label:'X · Camera',kind:'button',side:'right',index:3,apple:2},
 {name:'reset',label:'Y · Reset',kind:'button',side:'right',index:2,apple:3},
 {name:'headlights',label:'↑ · Headlights',kind:'button',side:'left',index:12},
 {name:'engine',label:'↓ · Engine',kind:'button',side:'left',index:13},
 {name:'leftSignal',label:'← · Signal',kind:'button',side:'left',index:14},
 {name:'rightSignal',label:'→ · Signal',kind:'button',side:'left',index:15},
 {name:'pause',label:'+ · Pause',kind:'button',side:'right',index:9}
];
const apple=d=>/joy-con\s*\(l\/r\).*extended gamepad/i.test(d.id);
const paired=d=>apple(d)||(d.mapping==='standard'&&d.axes.length>=4&&!/joy-con\s*\([lr]\)/i.test(d.id));
function poll(){try{return readGamepads(navigator.getGamepads?.()||[]);}catch{return [];}}
let saved={};try{saved=JSON.parse(localStorage.getItem('overdrive-pad-v1')||'{}')||{};}catch{}
function persist(){try{localStorage.setItem('overdrive-pad-v1',JSON.stringify(saved));}catch{}}
function bindings(ds){
 const b={};for(const c of controls){if(matchingDevice(ds,saved[c.name])){b[c.name]=saved[c.name];continue;}
 const d=ds.find(paired);if(!d)continue;const index=apple(d)&&c.apple!==undefined?c.apple:c.index;
 if(c.kind==='axis'?Number.isFinite(d.axes[index]):!!d.buttons[index])b[c.name]={id:d.id,key:d.key,kind:c.kind,index,sign:c.direction??1,center:0};
 }return b;
}
function values(ds,b){let result={};for(const c of controls){const a=b[c.name],d=matchingDevice(ds,a);result[c.name]=!d?0:c.kind==='axis'?axisValue(d.axes[a.index],a):Math.max(d.buttons[a.index]?.pressed?1:0,d.buttons[a.index]?.value||0);}return result;}
let mapState=null,prevPad={};const rows={};
for(const c of controls){const row=document.createElement('div');row.className='binding';const label=document.createElement('span'),btn=document.createElement('button');label.textContent=c.label;btn.textContent='Map';row.append(label,btn);$('bindings').append(row);rows[c.name]=row;btn.onclick=()=>{const ds=poll();if(!ds.length){$('map-status').textContent='Connect your Joy-Cons and press any button first.';return;}mapState={c,baseline:ds,previous:ds,readyAt:performance.now()+350,neutral:false};$('map-status').textContent='Release the controls, then '+(c.kind==='axis'?'move ':'press ')+c.label;};}
$('clear-map').onclick=()=>{saved={};persist();mapState=null;$('map-status').textContent='Default layout restored.';};
function mapTick(ds,now){let m=mapState;if(!m)return;if(now<m.readyAt){m.baseline=m.previous=ds;return;}if(!m.neutral){const neutral=ds.every(d=>d.buttons.every(b=>!b.pressed&&b.value<.6)&&(m.c.kind==='button'||d.axes.some(a=>Math.abs(a)<.23)));if(neutral){m.neutral=true;m.baseline=m.previous=ds;}return;}
 const b=learnBinding(m.c,m.baseline,m.previous,ds,{});m.previous=ds;if(b){const current=bindings(ds),other=Object.keys(current).find(n=>n!==m.c.name&&current[n].kind===b.kind&&current[n].id===b.id&&current[n].index===b.index);if(other&&current[m.c.name])saved[other]=current[m.c.name];saved[m.c.name]=b;persist();$('map-status').textContent=m.c.label+' mapped.';mapState=null;}}
const touch={steer:0,gas:0,brake:0,boost:0,handbrake:0};
const touchToggle=$('touch-toggle');touchToggle.checked=matchMedia('(pointer:coarse)').matches;
let touchExplicit=false;
function syncTouch(){$('touch').hidden=!(started&&!paused&&touchToggle.checked);}
touchToggle.onchange=()=>{touchExplicit=true;syncTouch();};
let stickPointer=null;
function stickMove(e){const r=$('steering').getBoundingClientRect(),dx=clamp((e.clientX-r.left-r.width/2)/(r.width*.38),-1,1);touch.steer=dx;$('steering').firstElementChild.style.transform='translate(calc(-50% + '+dx*r.width*.32+'px),-50%)';}
$('steering').onpointerdown=e=>{stickPointer=e.pointerId;$('steering').setPointerCapture(e.pointerId);stickMove(e);e.preventDefault();};
$('steering').onpointermove=e=>{if(e.pointerId===stickPointer)stickMove(e);};
function clearStick(){stickPointer=null;touch.steer=0;$('steering').firstElementChild.style.transform='translate(-50%,-50%)';}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])$('steering').addEventListener(ev,clearStick);
for(const [id,name] of [['touch-gas','gas'],['touch-brake','brake'],['touch-boost','boost'],['touch-drift','handbrake']]){const o=$(id);o.onpointerdown=e=>{o.setPointerCapture(e.pointerId);touch[name]=1;e.preventDefault();};for(const ev of ['pointerup','pointercancel','lostpointercapture'])o.addEventListener(ev,()=>{touch[name]=0;});}
function clearInputs(){keys.clear();for(const n in touch)touch[n]=0;clearStick();drag=null;}
function recenter(){look.yaw=look.pitch=0;recenterDeviceLook(sensor,look);toast('View recentered');}
async function motionEnable(on){
 if(!on){enableDeviceLook(sensor,false,look);$('motion').textContent='Enable motion';$('motion-status').textContent='Motion · off';return;}
 try{if(typeof DeviceOrientationEvent==='undefined'){toast('Orientation sensor unavailable; drag to look.');return;}if(typeof DeviceOrientationEvent.requestPermission==='function'){const permission=await DeviceOrientationEvent.requestPermission();if(permission!=='granted'){enableDeviceLook(sensor,false,look);toast('Motion permission not granted. Drag to look.');return;}}
 look.yaw=look.pitch=0;enableDeviceLook(sensor,true,look,true);$('motion').textContent='Disable motion';$('motion-status').textContent='Motion · waiting';
 setTimeout(()=>{if(sensor.enabled&&!sensor.ready){$('motion-status').textContent='Motion · no sensor data';toast('No orientation data received. Drag view or retry motion in settings.');}},1800);
 }catch(e){toast('Motion unavailable: drag to look.');}}
window.addEventListener('deviceorientation',e=>{if(updateDeviceLook(sensor,e,performance.now(),window.screen.orientation?.angle??window.orientation??0,look))$('motion-status').textContent='Motion · active';},{passive:true});
$('motion').onclick=()=>motionEnable(!sensor.enabled);$('recenter').onclick=recenter;
$('view').addEventListener('pointerdown',e=>{if(!started||paused||sensor.ready&&sensor.enabled)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};$('view').setPointerCapture(e.pointerId);});
$('view').addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;look.yaw+=(e.clientX-drag.x)*.006;look.pitch=clamp(look.pitch+(e.clientY-drag.y)*.006,-1.5,1.3);drag.x=e.clientX;drag.y=e.clientY;});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])$('view').addEventListener(ev,()=>drag=null);
function toggleCamera(){cockpit=!cockpit;$('camera').textContent='Camera: '+(cockpit?'cockpit':'chase');toast(cockpit?'Cockpit view':'Chase view');}
function reset(){resetCar(car);recenter();toast('Vehicle reset');}
function toggleEngine(){car.engine=!car.engine;$('engine').textContent='Engine: '+(car.engine?'on':'off');toast(car.engine?'Engine on':'Engine off');}
function toggleLight(){lighting=!lighting;toast(lighting?'Headlights on':'Headlights off');}
function signal(x){indicator=indicator===x?'':x;toast(indicator?indicator+' turn signal':'Turn signal off');}
function setPause(v){if(!started)return;paused=v;$('settings').hidden=!v;mapState=null;clearInputs();syncTouch();if(!v)soundStart();}
$('pause').onclick=()=>setPause(!paused);$('close').onclick=()=>setPause(false);
$('camera').onclick=toggleCamera;$('reset').onclick=reset;$('engine').onclick=toggleEngine;
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement){await document.exitFullscreen();return;}const request=$('game').requestFullscreen||$('game').webkitRequestFullscreen;if(request){await request.call($('game'));}else toast('Already using the available browser viewport.');}catch{toast('Full screen is not available on this device.');}};
$('manual').onchange=()=>{car.manual=$('manual').checked;};$('quality').onchange=resize;
const actions={horn,recenter,camera:toggleCamera,reset,headlights:toggleLight,engine:toggleEngine,leftSignal:()=>signal('left'),rightSignal:()=>signal('right'),pause:()=>setPause(!paused)};
const keyActions={h:'horn',c:'recenter',v:'camera',Backspace:'reset',f:'headlights',m:'engine',Escape:'pause',q:'leftSignal',e:'rightSignal'};
window.addEventListener('keydown',e=>{if(e.target.matches?.('input,select,textarea'))return;const key=e.key.length===1?e.key.toLowerCase():e.key;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Backspace','Escape'].includes(key))e.preventDefault();if(started&&!e.repeat){const a=keyActions[key];if(a&&(!paused||a==='pause'))actions[a]();if(!paused&&car.manual){if(key==='u')shiftGear(car,1);if(key==='j')shiftGear(car,-1);}}keys.add(key);});
window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));window.addEventListener('blur',clearInputs);
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearInputs();if(started)setPause(true);}else if(sensor.enabled)invalidateDeviceLook(sensor,look);});
function resize(){if(!renderer)return;let w=$('game').clientWidth,h=$('game').clientHeight;renderer.setPixelRatio(Math.min(devicePixelRatio||1,Number($('quality').value)));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
window.addEventListener('resize',resize);
const map=$('map'),mc=map.getContext('2d');
function drawMap(){const w=map.width,h=map.height;const X=x=>w/2+x/(ARENA.halfX*2+18)*w,Z=z=>h/2+z/(ARENA.halfZ*2+18)*h;
 mc.fillStyle='#172631';mc.fillRect(0,0,w,h);mc.strokeStyle='#728d98';mc.lineWidth=2;mc.strokeRect(X(-ARENA.halfX),Z(-ARENA.halfZ),X(ARENA.halfX)-X(-ARENA.halfX),Z(ARENA.halfZ)-Z(-ARENA.halfZ));mc.strokeStyle='#4c5f6c';mc.lineWidth=1;mc.strokeRect(X(-144),Z(-200),X(144)-X(-144),Z(200)-Z(-200));for(const b of BLOCKS){mc.fillStyle='#6a7880';mc.fillRect(X(b.x-b.w/2),Z(b.z-b.d/2),b.w/(ARENA.halfX*2+18)*w,b.d/(ARENA.halfZ*2+18)*h);}mc.fillStyle='#e1a749';for(const r of RAMPS)mc.fillRect(X(r.x-r.w/2),Z(r.z-r.len),r.w/(ARENA.halfX*2+18)*w,r.len/(ARENA.halfZ*2+18)*h);mc.save();mc.translate(X(car.x),Z(car.z));mc.rotate(car.yaw);mc.fillStyle='#78e9f2';mc.beginPath();mc.moveTo(0,-12);mc.lineTo(7,9);mc.lineTo(0,5);mc.lineTo(-7,9);mc.closePath();mc.fill();mc.restore();}
function drawHUD(){ $('speed').textContent=Math.round(car.speed*3.6);$('gear').textContent=car.forwardSpeed<-1?'R':(car.manual?'M':'D')+' · '+car.gear;$('nitro-value').textContent=Math.round(car.boost)+'%';$('nitro').style.width=car.boost+'%';$('score').textContent=Math.floor(car.score).toLocaleString();$('combo').textContent=car.air?'AIRBORNE':car.drift>.15?'DRIFT  '+car.drift.toFixed(1)+'s':'';$('car-state').textContent=!car.engine?'ENGINE OFF':car.boosting?'BOOST ACTIVE':car.air?'AIRBORNE':car.drift>.15?'DRIFTING':indicator?indicator.toUpperCase()+' SIGNAL':'FREE DRIVE';drawMap();}
let lastFrame=performance.now(),acc=0,lastHUD=0,shiftLock=false,wasPads=0;
function animate(now){requestAnimationFrame(animate);const dt=Math.min(.085,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
 const ds=poll(),b=bindings(ds),pads=values(ds,b),pressed=n=>(pads[n]||0)>.6&&(prevPad[n]||0)<=.6;
 if(ds.length!==wasPads){wasPads=ds.length;$('controller-status').textContent=ds.length?'Joy-Con · '+ds.length+' device'+(ds.length>1?'s':''):'Joy-Con · not connected';if(!touchExplicit){touchToggle.checked=!ds.length&&matchMedia('(pointer:coarse)').matches;syncTouch();}}
 if(mapState)mapTick(ds,now);else if(started){if(pressed('pause'))actions.pause();if(!paused){for(const n in actions)if(n!=='pause'&&pressed(n))actions[n]();if(car.manual&&Math.abs(pads.shift||0)>.65&&!shiftLock){shiftGear(car,pads.shift>0?1:-1);shiftLock=true;}if(Math.abs(pads.shift||0)<.25)shiftLock=false;}}
 prevPad=pads;
 const stick=Math.abs(pads.steer||0)>.14?Math.sign(pads.steer)*(Math.abs(pads.steer)-.14)/.86:0;
 const input={steer:clamp((stick+touch.steer+(keys.has('d')||keys.has('ArrowRight')?1:0)-(keys.has('a')||keys.has('ArrowLeft')?1:0))*Number($('sensitivity').value),-1,1),gas:Math.max(pads.gas||0,touch.gas,Number(keys.has('w')||keys.has('ArrowUp'))),brake:Math.max(pads.brake||0,touch.brake,Number(keys.has('s')||keys.has('ArrowDown'))),boost:(pads.boost||0)>.55||touch.boost||keys.has('Shift'),handbrake:(pads.handbrake||0)>.55||touch.handbrake||keys.has(' ')};
 if(started&&!paused){acc+=dt;while(acc>=1/120){stepCar(car,input);acc-=1/120;}const d=consumeDeviceLook(sensor,dt,look);if(d.active){look.yaw+=d.yaw;look.pitch+=d.pitch;}}else acc=0;
 updateAudio(input);
 carView.update(car,started&&!paused?dt:0,{braking:input.brake>.1,lights:lighting,indicator});
 if(cockpit){const pos=new T.Vector3(-.44,1.32,.29);carView.chassis.localToWorld(pos);camera.position.copy(pos);camera.rotation.set(look.pitch,-car.yaw+look.yaw,0,'YXZ');}else{const a=car.yaw-look.yaw;const v=new T.Vector3(car.x-Math.sin(a)*8.2,car.y+3.4+Math.sin(look.pitch)*3,car.z+Math.cos(a)*8.2);camera.position.copy(v);camera.lookAt(car.x,car.y+1.0,car.z);}
 if(!started){camera.position.set(6.8,3.5,189.8);camera.lookAt(0,1.0,175);}
 carView.mirrorRender(renderer,scene,car,started&&cockpit&&!paused&&$('mirror-toggle').checked);
 renderer.render(scene,camera);
 if(now-lastHUD>90){lastHUD=now;drawHUD();if(paused)for(const c of controls)rows[c.name].classList.toggle('mapped',!!b[c.name]);}
 if(toastUntil&&now>toastUntil){$('toast').hidden=true;toastUntil=0;}
}
$('start-drive').onclick=()=>{if(!renderer)return;started=true;paused=false;resetCar(car);$('start').hidden=true;$('hud').hidden=false;$('sound').checked=$('start-audio').checked;syncTouch();if($('start-audio').checked)soundStart();if($('start-motion').checked)motionEnable(true);};
async function init(){try{
 T=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'});renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
 scene=new T.Scene();camera=new T.PerspectiveCamera(76,1,.035,900);createWorld(T,scene,renderer);carView=createCarView(T,scene);resize();$('start-drive').disabled=false;$('start-drive').textContent='Enter circuit';$('load-status').textContent='Circuit ready.';requestAnimationFrame(animate);
 }catch(e){console.error(e);$('load-status').textContent='Could not load the 3D circuit. '+String(e.message||e)+' Refresh and try again.';}}
init();
