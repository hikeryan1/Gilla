import {frameTiming} from './relay-frame-core.js';
import {MAP,SIDE,SPAWN,RELAYS,NOTES,SUPPLIES,EXIT,CLIMB_PANEL,cell,tile,locationName,createRelayGame,startRelay,powerCount,nearestAction,interactRelay,dropCell,deployBeacon,stepRelay,setPaused,timeLabel,saveSnapshot,restoreSnapshot} from './relay-core.js?v=3';
const $=id=>document.getElementById(id);
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function createRelayRuntime({state,view,resetPlayer,recenter,renderer}){
 const SAVE='gilla-relay-checkpoint-v1',BEST='gilla-relay-best-v1';
 const game=createRelayGame(),keys=new Set(),touch=new Map(),menu=$('relay-menu'),mapPanel=$('relay-map-panel'),note=$('relay-note');
 let saved=null;try{saved=restoreSnapshot(JSON.parse(localStorage.getItem(SAVE)||'null'));}catch{}
 let inspecting=false,mapOpen=false,flash=false,audio=null,ambience=null,audioOn=false,showTouch=true,lastEvent=0,lastUI=0,lastHop=0,lastAir=false,drag=null,lastFace={},qualityScale=1,lastQuality=0,fpsSamples=[],statusUntil=0,lastProximity=0,movePulse=null;
 const drawCanvas=$('relay-map-canvas'),ctx=drawCanvas.getContext('2d');
 function canPlay(){return !inspecting&&game.status==='playing'&&!mapOpen&&note.hidden&&!document.hidden;}
 function clear(){keys.clear();touch.clear();drag=null;movePulse=null;}
 function playerReset(p){resetPlayer(p);view.yaw=0;view.pitch=-.12;recenter();}
 function storeCheckpoint(){const snap=saveSnapshot(game);if(!snap)return;try{localStorage.setItem(SAVE,JSON.stringify(snap));}catch{}}
 function loadCheckpoint(){
  if(!saved)return;Object.assign(game,saved);saved=null;lastEvent=0;lastAir=false;lastHop=0;flash=false;mapOpen=false;mapPanel.hidden=true;note.hidden=true;
  playerReset(game.checkpoint);menu.hidden=true;clear();syncButtons();updateHUD(performance.now(),true);
 }
 $('relay-resume-save').onclick=loadCheckpoint;
 function start(){
  try{localStorage.removeItem(SAVE);}catch{}saved=null;
  startRelay(game,$('relay-difficulty').value);lastEvent=0;lastHop=0;lastAir=false;flash=false;mapOpen=false;mapPanel.hidden=true;note.hidden=true;
  playerReset(SPAWN);menu.hidden=true;clear();syncButtons();updateHUD(performance.now(),true);
 }
 function pause(){
  if(game.status==='playing'){setPaused(game,true);storeCheckpoint();clear();menu.hidden=false;renderMenu();}
  else if(game.status==='paused'){setPaused(game,false);menu.hidden=true;clear();}
 }
 function renderMenu(){
  const ready=game.status==='ready',won=game.status==='escaped';
  $('relay-menu-title').textContent=won?'Signal restored':ready?'The Relay Station':'Expedition paused';
  $('relay-menu-copy').textContent=won?'You restored all three relays and opened the emergency exit.':ready?'Find the three cells. Restore the station. Reach the emergency exit.':'Your progress is preserved.';
  $('relay-start').disabled=false;
  $('relay-start').textContent=won?'Play again':ready?'Start expedition':'Resume';
  $('relay-summary').hidden=!won;
  if(won)$('relay-summary').textContent=timeLabel(game.completeAt??game.elapsed)+'  ·  '+game.notes.length+'/3 logs  ·  '+game.catches+' returns';
  $('relay-restart').hidden=ready||won;$('relay-difficulty-wrap').hidden=!ready&&!won;
  $('relay-resume-save').hidden=!(ready&&saved);if(ready&&saved)$('relay-resume-save').textContent='Resume checkpoint · '+powerCount(saved)+'/3';
  if(won){try{const key=BEST+'-'+game.difficulty,prev=Number(localStorage.getItem(key))||Infinity,best=Math.min(prev,game.completeAt);localStorage.setItem(key,String(best));$('relay-summary').textContent+='  ·  Best '+timeLabel(best);}catch{}}
 
 }
 $('relay-camera').disabled=false;$('relay-camera-switch').disabled=false;
 $('relay-camera').onclick=()=>{($('start').disabled?$('stop'):$('start')).click();};
 $('relay-camera-switch').onclick=()=>{$('switch-camera').click();};
 $('relay-start').onclick=()=>{if(game.status==='paused')pause();else start();};
 $('relay-restart').onclick=start;
 $('relay-pause').onclick=()=>{if(mapOpen)toggleMap(false);else pause();};
 function toggleMap(force){if(game.status!=='playing'&&!mapOpen)return;mapOpen=force??!mapOpen;mapPanel.hidden=!mapOpen;clear();if(mapOpen)drawMap();syncButtons();}
 $('relay-map-toggle').onclick=()=>toggleMap();$('relay-close-map').onclick=()=>toggleMap(false);
 function toggleFlash(){if(!canPlay())return;flash=!flash;syncButtons();sfx('click');}
 function action(){if(!canPlay())return;interactRelay(game,state.pos,view.yaw);if(game.noteOpen){
  $('relay-note-title').textContent=game.noteOpen.title;$('relay-note-body').textContent=game.noteOpen.body;note.hidden=false;game.noteOpen=null;clear();
 }updateHUD(performance.now(),true);}
 $('relay-close-note').onclick=()=>{note.hidden=true;clear();};
 $('relay-use').onclick=action;$('relay-drop').onclick=()=>{if(canPlay())dropCell(game,state.pos,view.yaw);};$('relay-light').onclick=toggleFlash;
 $('relay-beacon').onclick=()=>{if(canPlay())deployBeacon(game,state.pos,view.yaw);};
 $('relay-touch-toggle').onclick=()=>{showTouch=!showTouch;$('relay-touch').hidden=!showTouch;$('relay-touch-toggle').textContent=showTouch?'Hide touch controls':'Show touch controls';clear();};
 function syncButtons(){
  $('relay-light').setAttribute('aria-pressed',String(flash));$('relay-light').textContent=flash?'Light on':'Light off';
  $('relay-map-toggle').setAttribute('aria-pressed',String(mapOpen));
 }
 // Opt-in, low-volume local sound effects. No music, microphone, or recording.
 function startAmbience(){
  if(ambience||!audio)return;
  const length=audio.sampleRate*2,buffer=audio.createBuffer(1,length,audio.sampleRate),samples=buffer.getChannelData(0);
  // Low, non-musical ventilation noise, volume limited and opt-in.
  let n=0;for(let i=0;i<length;i++){n=.93*n+.07*(Math.random()*2-1);samples[i]=n*.5;}
  const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();source.buffer=buffer;source.loop=true;
  filter.type='lowpass';filter.frequency.value=390;gain.gain.value=.022;source.connect(filter).connect(gain).connect(audio.destination);source.start();ambience={source,gain,filter};
 }
 function sfx(kind){
  if(!audioOn||!audio||audio.state!=='running')return;
  const now=audio.currentTime,osc=audio.createOscillator(),g=audio.createGain(),tone=kind==='power'?510:kind==='pickup'?323:kind==='reset'?104:kind==='beacon'?245:kind==='win'?740:kind==='land'?72:kind==='hop'?115:185;
  osc.type=kind==='reset'||kind==='land'?'triangle':'sine';osc.frequency.setValueAtTime(tone,now);osc.frequency.exponentialRampToValueAtTime(Math.max(45,tone*(kind==='power'?1.36:.70)),now+.14);
  g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(kind==='land'?.025:.045,now+.018);g.gain.exponentialRampToValueAtTime(.0001,now+.18);
  osc.connect(g).connect(audio.destination);osc.start(now);osc.stop(now+.19);
 }
 $('relay-sound').onclick=async()=>{
  try{if(!audio)audio=new (window.AudioContext||window.webkitAudioContext)();audioOn=!audioOn;if(audioOn){await audio.resume();startAmbience();sfx('click');}else await audio.suspend();$('relay-sound').textContent=audioOn?'Sound on':'Sound off';$('relay-sound').setAttribute('aria-pressed',String(audioOn));}
  catch{$('relay-sound').textContent='Sound unavailable';audioOn=false;}
 };
 // Touch and keyboard are optional, camera-free accessibility/test controls.
 // Pointer capture prevents a stuck movement when a finger leaves a button.
 for(const b of document.querySelectorAll('[data-relay-hold]')){
  const k=b.dataset.relayHold;
  b.addEventListener('pointerdown',e=>{if(!canPlay())return;e.preventDefault();b.setPointerCapture?.(e.pointerId);touch.set(e.pointerId,k);if(['forward','back','left','right'].includes(k))movePulse=k;});
  const up=e=>touch.delete(e.pointerId);
  b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('lostpointercapture',up);
 }
 renderer.domElement.style.touchAction='none';
 renderer.domElement.addEventListener('pointerdown',e=>{
  if(!canPlay())return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture?.(e.pointerId);
 });
 renderer.domElement.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||!canPlay())return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
  view.yaw-=dx*.0042;view.pitch=clamp(view.pitch-dy*.0042,-1.35,1.13);recenter();
 });
 const end=e=>{if(drag?.id===e.pointerId)drag=null;};
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(ev,end);
 const keyCodes=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyC','Space','KeyE','KeyF','KeyQ','KeyB','KeyM','Escape']);
 window.addEventListener('keydown',e=>{
  if(e.target?.matches?.('input,select,textarea')||e.target?.matches?.('button')&&e.code==='Space'||!keyCodes.has(e.code))return;
  if(game.status==='ready'||game.status==='escaped')return;
  e.preventDefault();if(e.repeat)return;
  if(e.code==='Escape'){if(!note.hidden){note.hidden=true;return;}if(mapOpen)toggleMap(false);else pause();return;}
  if(e.code==='KeyM'){toggleMap();return;}if(!canPlay())return;
  if(e.code==='KeyE'){action();return;}if(e.code==='KeyF'){toggleFlash();return;}if(e.code==='KeyQ'){dropCell(game,state.pos,view.yaw);return;}if(e.code==='KeyB'){deployBeacon(game,state.pos,view.yaw);return;}
  keys.add(e.code);const dir={KeyW:'forward',Space:'forward',KeyS:'back',KeyA:'left',KeyD:'right'}[e.code];if(dir)movePulse=dir;
 });
 window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',clear);
 window.addEventListener('pagehide',storeCheckpoint);
 document.addEventListener('visibilitychange',()=>{clear();if(document.hidden&&game.status==='playing'){setPaused(game,true);storeCheckpoint();menu.hidden=false;renderMenu();}});
 const held=k=>[...touch.values()].includes(k);
 function readAssist(input,dt){
  if(!canPlay())return null;
  const turn=(held('turn-left')||keys.has('ArrowLeft')?1:0)-(held('turn-right')||keys.has('ArrowRight')?1:0),pitch=(keys.has('ArrowUp')?1:0)-(keys.has('ArrowDown')?1:0);
  if(turn||pitch){view.yaw+=turn*dt*2.25;view.pitch=clamp(view.pitch+pitch*dt*1.35,-1.35,1.13);recenter();}
  // For a verified paired Joy-Con browser mapping, either main face button
  // interacts. No guessed raw-controller button mapping.
  const pad=input.devices?.find(d=>/joy-con\s*\(l\/r\).*extended gamepad/i.test(d.id));
  if(pad){
   const pressed=i=>pad.buttons[i]?.pressed||pad.buttons[i]?.value>.65;
   const pair=[pressed(0)||pressed(1),pressed(2),pressed(3)];
   if(pair[0]&&!lastFace.action)action();
   if(pair[1]&&!lastFace.light)toggleFlash();
   if(pair[2]&&!lastFace.beacon)deployBeacon(game,state.pos,view.yaw);
   lastFace={action:pair[0],light:pair[1],beacon:pair[2]};
  }else lastFace={};
  const pulse=state.hop?null:movePulse;if(pulse)movePulse=null;
  const z=(held('forward')||keys.has('KeyW')||keys.has('Space')||pulse==='forward'?1:0)-(held('back')||keys.has('KeyS')||pulse==='back'?1:0),x=(held('right')||keys.has('KeyD')||pulse==='right'?1:0)-(held('left')||keys.has('KeyA')||pulse==='left'?1:0);
  return {yaw:z||x?view.yaw-Math.atan2(x,z):undefined,climb:held('climb')||keys.has('KeyC'),gain:Math.min(1.65,Number($('gain').value)*.85)};
 }
 function drawMap(){
  const w=drawCanvas.width,h=drawCanvas.height,size=Math.min(w,h)/SIDE;ctx.fillStyle='#101b1c';ctx.fillRect(0,0,w,h);
  for(let r=0;r<SIDE;r++)for(let c=0;c<SIDE;c++){
   const walk=MAP[r][c]==='.';ctx.fillStyle=walk?(game.visited.has(r*SIDE+c)?'#36504c':'#202f2e'):'#11191a';ctx.fillRect(c*size+1,r*size+1,size-2,size-2);
  }
  function marker(p,color,sizeFactor=.29){const t=tile(p);ctx.fillStyle=color;ctx.beginPath();ctx.arc((t.c+.5)*size,(t.r+.5)*size,size*sizeFactor,0,Math.PI*2);ctx.fill();}
  for(const r of RELAYS){
   marker(r.socket,game.relays[r.id]?'#75e5ad':r.color,.30);
   const ts=tile(r.socket);ctx.fillStyle='#142122';ctx.font='bold '+Math.round(size*.43)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(r.label[0],(ts.c+.5)*size,(ts.r+.5)*size);
   if(game.items[r.id]){
    const p=tile(game.items[r.id]),x=(p.c+.5)*size,y=(p.r+.5)*size;ctx.fillStyle=r.color;ctx.beginPath();ctx.moveTo(x,y-size*.21);ctx.lineTo(x+size*.21,y);ctx.lineTo(x,y+size*.21);ctx.lineTo(x-size*.21,y);ctx.closePath();ctx.fill();
   }
  }
  for(const u of SUPPLIES)if(!game.supplies.includes(u.id))marker(u,'#94e7af',.13);
  marker(EXIT,powerCount(game)===3?'#a4ecb2':'#ef806b',.37);marker(CLiMB(), '#e6c66b',.20);
  const p=tile(state.pos),cx=(p.c+.5)*size,cz=(p.r+.5)*size;
  ctx.save();ctx.translate(cx,cz);ctx.rotate(-view.yaw);ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(0,-size*.42);ctx.lineTo(size*.30,size*.32);ctx.lineTo(0,size*.14);ctx.lineTo(-size*.30,size*.32);ctx.closePath();ctx.fill();ctx.restore();
 }
 function CLiMB(){return {x:CLIMB_PANEL.x,z:CLIMB_PANEL.z+.45};}
 function updateHUD(t,force=false){
  if(!force&&t-lastUI<110)return;lastUI=t;
  $('relay-camera').textContent=$('start').disabled?'Stop camera':'Enable Joy-Con camera';
  $('relay-camera-switch').textContent=$('switch-camera').textContent.replace('Use ','');
  $('relay-camera-switch').disabled=$('switch-camera').disabled;
  $('relay-camera-status').textContent=$('camera-status').textContent;
  $('relay-count').textContent=powerCount(game)+'/3';$('relay-zone').textContent=locationName(state.pos);
  $('relay-time').textContent=timeLabel(game.elapsed);$('relay-carry').textContent=game.carry?RELAYS.find(r=>r.id===game.carry).name+' cell':'Empty';
  $('relay-logs').textContent=game.notes.length+'/3';$('relay-beacon').textContent='Beacon '+game.beacons;
  $('relay-drop').disabled=!game.carry||!canPlay();$('relay-beacon').disabled=game.beacons<=0||!canPlay();
  const actionInfo=nearestAction(game,state.pos,view.yaw);$('relay-prompt').textContent=actionInfo?.label??(powerCount(game)===3?'Find the emergency exit':game.carry?'Find the '+RELAYS.find(r=>r.id===game.carry).name+' socket':'Find cells and matching relay consoles');
  $('relay-use').disabled=!actionInfo||!canPlay();
  const level=game.enemy.mode==='search'?'SEARCHING':game.enemy.mode==='investigate'?'DISTRACTED':game.enemy.mode==='dormant'?'SIGNAL QUIET':'PATROL';
  $('relay-threat').textContent=level;$('relay-threat').classList.toggle('alert',game.alert>.52);
  $('relay-alert-meter').style.width=(game.alert*100).toFixed(0)+'%';
  for(const r of RELAYS){const el=$('relay-'+r.id);el.classList.toggle('online',game.relays[r.id]);el.textContent=(game.relays[r.id]?'✓ ':'')+r.name;}
  if(game.event&&game.event.id!==lastEvent){lastEvent=game.event.id;statusUntil=t+3600;$('relay-message').textContent=game.event.message;$('relay-message').hidden=false;sfx(game.event.kind);if(['power','note','reset'].includes(game.event.kind))storeCheckpoint();}
  if(t>statusUntil)$('relay-message').hidden=true;
  if(mapOpen)drawMap();
 }
 function afterStep(result,input,dt,t,rawDt=dt){
  if(ambience&&audioOn&&audio?.state==='running'){
   ambience.gain.gain.setTargetAtTime(canPlay()?.023+game.alert*.014:0,audio.currentTime,.3);
   ambience.filter.frequency.setTargetAtTime(290+game.alert*170,audio.currentTime,.4);
  }
  if(canPlay()){
   for(const subDt of frameTiming(dt*1000,0).steps){
    const outcome=stepRelay(game,{player:state.pos,dt:subDt,hopCount:state.hopCount,flashlight:flash});
    if(outcome?.reset){playerReset(outcome.reset);lastHop=0;lastAir=false;break;}
   }
   if(state.hopCount>lastHop){sfx('hop');lastHop=state.hopCount;}
   if(lastAir&&!state.hop)sfx('land');lastAir=!!state.hop;
   if(game.alert>.62&&t-lastProximity>2000){lastProximity=t;sfx('warning');}
  }
  if(game.status==='escaped'&&menu.hidden){clear();try{localStorage.removeItem(SAVE);}catch{}menu.hidden=false;renderMenu();}
  updateHUD(t);
  // Slow adaptive resolution avoids burdening mobile GPUs. Geometry and
  // controller sampling remain unchanged when the resolution scales.
  if(rawDt>.001&&rawDt<.5)fpsSamples.push(rawDt);if(fpsSamples.length>90)fpsSamples.shift();
  if(game.status==='playing'&&t-lastQuality>2200&&fpsSamples.length>18){
   lastQuality=t;const mean=fpsSamples.reduce((a,b)=>a+b,0)/fpsSamples.length,rate=1/mean;
   const next=rate<36?Math.max(.55,qualityScale-.14):rate>54?Math.min(1,qualityScale+.06):qualityScale;
   if(Math.abs(next-qualityScale)>.01){qualityScale=next;renderer.setPixelRatio(Math.min(1.25,window.devicePixelRatio||1)*qualityScale);}
   $('relay-quality').textContent=Math.round(rate)+' FPS';
  }
 }
 renderMenu();syncButtons();updateHUD(0,true);
 return {game,canPlay,readAssist,afterStep,setInspect:value=>{inspecting=!!value;clear();},flashlight:()=>flash,reset:()=>{if(game.status==='ready')playerReset(SPAWN);else start();},menu};
}
