import {attachGameFullscreen} from './fullscreen-core.js';
import {createDeviceLook,enableDeviceLook,updateDeviceLook,consumeDeviceLook,recenterDeviceLook,invalidateDeviceLook,deviceLookActive} from './device-look-core.js?v=3';
import {createRoomState,resetRoom,startAtClimbingWall,roomStep,ROOM,handWorld,rotateLocal,visualWrist,extendedWrist,localHand} from './joy-room-core.js?v=18';
import {constrainFreeWrist,keepElbowOutside,sideX,bodyTrackedWrist,constrainTrackedWrist,trackedActionPose} from './joy-arm-visual-core.js?v=3';
import {createStableArm,solveStableArm} from './stable-arm-core.js';
import {createMonkeyAvatar,MONKEY_SHOULDER} from './monkey-avatar.js?v=8';
import {shoulderButtons,readyWrist,mixWrist,clearButtonPush} from './joy-button-push-core.js?v=6';
import {createSandbox,resetSandbox,stepSandbox,objectButtons} from './joy-sandbox-core.js?v=6';
import {fusedArmGoal,freshMarker,preciseMarker} from './joy-arm-pose-core.js?v=2';
import {createLiveArm,stepLiveArm,solveLiveArm,constrainLiveWrist} from './joy-live-arm-core.js?v=1';
import {createSandboxView} from './joy-sandbox-view.js?v=4';
import {frameTiming,motionTimeline} from './relay-frame-core.js?v=3';
import {createPadArm,stepPadArm,DEFAULT_ARM_RESPONSE} from './joy-pad-arm-core.js?v=2';
import {createGripToggle,resetGripToggle,stepGripToggle} from './joy-grip-toggle.js?v=1';
import {createMaze} from './escape-maze-core.js?v=1';
import {createEscapeRound,restartEscapeRound,stepEscapeRound,canEscapeMove,escapeSpeedFactor} from './escape-round-core.js?v=1';
import {createMazeView} from './escape-maze-view.js?v=1';
import {createWideHalls,RISE} from './wide-halls-core.js?v=2';
import {createWideHallsView} from './wide-halls-view.js?v=2';
import {createNaturalPadArm,solveNaturalPadArm} from './natural-pad-arm.js?v=1';
import {createEscapeAudio} from './escape-audio.js?v=1';
const emptyButtons=()=>({left:false,right:false,available:{left:false,right:false}});
const $=id=>document.getElementById(id);
export async function createJoyRoom(){
 const container=$('room-view'),loading=$('room-load'),relayMode=document.body.dataset.world==='relay',controllerMode=document.body.dataset.controls==='pad',escapeMode=document.body.dataset.world==='escape',backroomsMode=document.body.dataset.world==='backrooms';
 let THREE,renderer,relayCore,relayView,relayRuntime,stage,runtime;
 try{THREE=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');if(relayMode){[relayCore,relayView,relayRuntime]=await Promise.all([import('./relay-core.js?v=3'),import('./relay-view.js?v=3'),import('./relay-runtime.js?v=4')]);}renderer=new THREE.WebGLRenderer({antialias:backroomsMode,powerPreference:'high-performance'});}
 catch(e){loading.textContent='The 3D room could not start. Reload in Safari with WebGL enabled.';throw e;}
 renderer.domElement.setAttribute('aria-label',relayMode?'3D Relay Station expedition':escapeMode?'3D labyrinth escape game':backroomsMode?'3D yellow wallpaper exploration maze':'3D controller movement practice room');
 renderer.setPixelRatio(Math.min(backroomsMode?1.6:1.25,window.devicePixelRatio||1));renderer.setClearColor('#c3b778');renderer.outputColorSpace=THREE.SRGBColorSpace;container.prepend(renderer.domElement);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(77,1,.045,backroomsMode?105:60);
 const V=(x,y,z)=>new THREE.Vector3(x,y,z),state=createRoomState(),view={yaw:0,pitch:relayMode?-.12:0};
 let sandbox=relayMode||escapeMode?null:createSandbox();const gripToggle=controllerMode?createGripToggle():null;let propView=null;
 const maze=escapeMode?createMaze():null,round=maze?createEscapeRound(maze):null;
 const backrooms=backroomsMode?createWideHalls():null,levelSandboxes=backrooms?[sandbox,createSandbox()]:null;
 let hallsView=null,propLevel=0;
 function placeBackroomsProps(){
  if(!backrooms)return;
  for(let level=0;level<2;level++){
   const sb=levelSandboxes[level],floor=backrooms.floors[level];
   const spots=[level===0?backrooms.spawn:{x:-27,y:0,z:27},...floor.rooms.filter(r=>r.type!=='stair').map(r=>({x:r.x,y:0,z:r.z}))];
   for(const [i,o] of sb.objects.entries()){
    o.id=level+'-'+o.id;o.level=level;
    const spot=i<6?spots[0]:spots[(i*3)%(spots.length-1)+1];
    let x=spot.x+(i<6?o.pos.x:0),z=spot.z+(i<6?o.pos.z-3.5:0),found=false;
    for(let n=0;n<16;n++){const a=n*2.4,dist=n===0?0:.3+n*.26;const q={x:x+Math.sin(a)*dist,z:z+Math.cos(a)*dist};if(floor.clear(q,o.r+.02)&&!sb.objects.slice(0,i).some(p=>Math.hypot(p.pos.x-q.x,p.pos.z-q.z)<p.r+o.r+.1)){o.pos.x=q.x;o.pos.z=q.z;found=true;break;}}
    if(!found){o.pos.x=spot.x;o.pos.z=spot.z;}
   }
  }
 }
 function transferHeld(from,to,level){for(const k of ['left','right']){const id=from.held[k],i=from.objects.findIndex(o=>o.id===id);if(i<0)continue;const [o]=from.objects.splice(i,1);from.held[k]=null;from.targets[k]=null;o.level=level;to.objects.push(o);to.held[k]=o.id;}}
 function syncFloorProps(){if(!backrooms)return;if(backrooms.nav.level!==propLevel){const old=levelSandboxes[propLevel];propLevel=backrooms.nav.level;sandbox=levelSandboxes[propLevel];transferHeld(old,sandbox,propLevel);}}
 function updatePropsView(){
  if(!backrooms)return;
  const active=backrooms.nav,objects=levelSandboxes.flatMap(s=>s.objects);
  propView.update(objects,sandbox.targets,o=>o.holder?active.base:o.level*RISE,o=>o.holder?active.base:o.level*RISE);
 }
 let mazeView=null;const escapeAudio=escapeMode&&$('escape-sound')?createEscapeAudio($('escape-sound')):null;
 if(relayMode){stage=relayView.createRelayView(THREE,scene);Object.assign(state.pos,relayCore.SPAWN);}
 else if(escapeMode){Object.assign(state.pos,round.spawn);view.yaw=round.spawnYaw;mazeView=createMazeView(THREE,scene,maze,round);}
 else if(backroomsMode){Object.assign(state.pos,backrooms.spawn);view.yaw=backrooms.spawnYaw;hallsView=createWideHallsView(THREE,scene,backrooms,renderer);placeBackroomsProps();propView=createSandboxView(THREE,scene,levelSandboxes.flatMap(s=>s.objects));updatePropsView();hallsView.update(state.pos);}
 else{
 scene.background=new THREE.Color('#d5c48e');scene.fog=new THREE.Fog('#c8b87c',16,35);
 scene.add(new THREE.HemisphereLight('#fff6da','#6c6749',2.2));
 const sun=new THREE.DirectionalLight('#fff2cd',1.8);sun.position.set(-4,7,2);scene.add(sun);
 const materials={
  wall:new THREE.MeshStandardMaterial({color:'#d7bf67',roughness:.85}),
  floor:new THREE.MeshStandardMaterial({color:'#c1a75e',roughness:.92}),
  ceiling:new THREE.MeshStandardMaterial({color:'#eadfbd',roughness:.88}),
  trim:new THREE.MeshStandardMaterial({color:'#645c3b',roughness:.85}),
  dark:new THREE.MeshStandardMaterial({color:'#344541',roughness:.8}),
  rail:new THREE.MeshStandardMaterial({color:'#dce4ab',roughness:.55}),
  white:new THREE.MeshStandardMaterial({color:'#fff0ca',emissive:'#e6d29e',emissiveIntensity:.8}),
  panel:new THREE.MeshStandardMaterial({color:'#416a62',roughness:.9}),
  marker:new THREE.MeshStandardMaterial({color:'#efe6b5',roughness:.8})
 };
 const box=(w,h,d,x,y,z,mat)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);scene.add(mesh);return mesh;};
 const width=ROOM.maxX-ROOM.minX,length=ROOM.maxZ-ROOM.minZ,wallH=4.7;
 box(width+.4,.15,length+.4,0,-.08,0,materials.floor);
 box(width+.4,.13,length+.4,0,wallH,0,materials.ceiling);
 box(.23,wallH,length+.45,ROOM.minX-.12,wallH/2,0,materials.wall);
 box(.23,wallH,length+.45,ROOM.maxX+.12,wallH/2,0,materials.wall);
 box(width+.45,wallH,.23,0,wallH/2,ROOM.minZ-.12,materials.wall);
 box(width+.45,wallH,.23,0,wallH/2,ROOM.maxZ+.12,materials.wall);
 // A single open yellow room with movable objects. No maze or special
 // climbing panel; every perimeter wall is the same virtual climbing surface.
 const grid=new THREE.GridHelper(18,18,'#9e9052','#c0ac61');grid.position.y=.005;scene.add(grid);
 for(let z=-6;z<=6;z+=4)for(const x of [-3.1,3.1])box(2.3,.10,1.12,x,wallH-.14,z,materials.white);
 propView=createSandboxView(THREE,scene,sandbox.objects);propView.update(sandbox.objects);


 }
 const avatar=createMonkeyAvatar(THREE),rigs=avatar.rigs;
 scene.add(avatar.group);
 const inspectScene=new THREE.Scene(),inspectCamera=new THREE.PerspectiveCamera(47,1,.045,60);
 inspectScene.background=new THREE.Color('#26392c');inspectCamera.layers.enable(1);
 inspectScene.add(new THREE.HemisphereLight('#fff4d7','#526b4c',2.4));
 const keyLight=new THREE.DirectionalLight('#fff6df',2.3);keyLight.position.set(-3,4,-4);inspectScene.add(keyLight);
 const rimLight=new THREE.DirectionalLight('#8dcb96',1.2);rimLight.position.set(3,2,3);inspectScene.add(rimLight);
 const displayFloor=new THREE.Mesh(new THREE.CircleGeometry(2,48),new THREE.MeshStandardMaterial({color:'#344c39',roughness:1}));displayFloor.rotation.x=-Math.PI/2;displayFloor.position.y=.01;inspectScene.add(displayFloor);
 let inspecting=false,practiceTimes=[],practiceQuality=1,practiceQualityAt=0;
 function setInspect(value){
  inspecting=!!value;container.classList.toggle('avatar-inspect',inspecting);
  $('avatar-view').textContent=inspecting?'Return to first person':'Inspect avatar';$('avatar-view').setAttribute('aria-pressed',String(inspecting));
  $('avatar-close').hidden=!inspecting;runtime?.setInspect(inspecting);
  (inspecting?inspectScene:scene).add(avatar.group);
  inspectCamera.aspect=camera.aspect;inspectCamera.updateProjectionMatrix();
 }
 $('avatar-view').onclick=()=>setInspect(!inspecting);$('avatar-close').onclick=()=>setInspect(false);
 for(const k of ['left','right']){rigs[k].ik=createStableArm({upper:.73,lower:.72});rigs[k].live=createLiveArm();rigs[k].pad=createPadArm();rigs[k].natural=createNaturalPadArm();if(escapeMode){const band=new THREE.Mesh(new THREE.TorusGeometry(.085,.014,8,18),new THREE.MeshBasicMaterial({color:'#ab9cf0'}));band.position.z=.018;band.visible=false;rigs[k].hand.add(band);rigs[k].lockBand=band;}}
 function showArm(side,pose,grip,anchor,extension,dt,previewPose=false,poseMode='rest',actionPose=null,aiGoal=null,marker=null,markerTarget=null,now=0,cameraOn=false,padLive=null){
  const r=rigs[side],sign=side==='left'?-1:1,shoulderLocal={x:sign*MONKEY_SHOULDER.x,y:MONKEY_SHOULDER.y,z:MONKEY_SHOULDER.z};
  const rest=previewPose?{x:sign*1.02,y:.38,z:-.32}:{x:sign*.40,y:.8,z:-.66};
  const live=controllerMode?padLive:stepLiveArm(r.live,{goal:aiGoal,marker,markerTarget,rest,shoulder:shoulderLocal,lengths:r.ik.lengths,now,dt,cameraOn:cameraOn&&!previewPose,side:sign});
  const tracked=!previewPose&&live.tracked;
  const length=r.ik.lengths.upper+r.ik.lengths.lower;
  const free0=tracked?live.target:constrainFreeWrist(shoulderLocal,rest,side,length,actionPose?0:extension,true);
  // Store the visual wrist as the starting point of deliberate push/grip
  // animation, never as a locomotion measurement.
  state.liveWrists[side]=tracked?{...free0}:null;
  // A prepared or pushing hand follows an explicitly animated wrist
  // target, not a rigid straight-arm extension or a camera-ray guess.
  const free=actionPose&&!previewPose?mixWrist(free0,actionPose.target,actionPose.weight):free0;
  const desired=anchor&&!inspecting?{...anchor.point}:handWorld(state.pos,free,view.yaw);
  if(backrooms?.nav.stair&&anchor?.type==='floor'&&!inspecting)desired.y+=backrooms.surfaceAt(anchor.point)-backrooms.nav.base;
  if(escapeMode&&!previewPose&&!anchor){Object.assign(desired,maze.clipHand(state.pos,desired));}
  else if(backroomsMode&&!previewPose&&!anchor){Object.assign(desired,backrooms.clipHand(state.pos,desired));}
  else if(!relayMode&&!previewPose&&!anchor){desired.x=Math.max(ROOM.minX+.13,Math.min(ROOM.maxX-.13,desired.x));desired.z=Math.max(ROOM.minZ+.12,Math.min(ROOM.maxZ-.12,desired.z));}
  const measured=rotateLocal({x:desired.x-state.pos.x,y:desired.y-state.pos.y,z:desired.z-state.pos.z},-view.yaw);
  const end=tracked&&!anchor?constrainLiveWrist(shoulderLocal,measured,r.ik.lengths):extendedWrist(shoulderLocal,{...measured,x:sideX(measured.x,side,anchor ? .10 : .14)},length,0);
  const fallbackHint=anchor?{x:sign*.40,y:-.72,z:-.27}:actionPose?{x:sign*.54,y:-.58,z:-.36}:{x:sign*.74,y:-.38,z:-.10};
  const elbowHint=!anchor&&!actionPose&&tracked?live.upper:fallbackHint;
  const rawSolved=backroomsMode&&controllerMode?null:tracked&&!anchor?solveLiveArm(r.ik,shoulderLocal,end,elbowHint,dt||1/60,sign,controllerMode||live.source==='pose'||live.source==='fusion'):solveStableArm(r.ik,shoulderLocal,end,elbowHint,dt||1/60,sign,24);
  const solved=backroomsMode&&controllerMode?solveNaturalPadArm(r.natural,r.ik,{side,shoulder:shoulderLocal,target:end,anchor:!!anchor,dt}):tracked&&!anchor?rawSolved:keepElbowOutside(rawSolved,side,r.ik.lengths.upper,r.ik.lengths.lower);
  const normal=anchor&&!inspecting?rotateLocal(anchor.normal,-view.yaw):null;
  const roll=!controllerMode&&poseMode!=='rest'&&!previewPose?state.visualMemory[side]?.last?.roll:undefined;
  r.update(solved,grip&&(!actionPose||anchor?.type==='wall'||controllerMode&&!anchor),dt||1/60,!!normal,normal,actionPose?undefined:roll);
  if(controllerMode)state.liveWrists[side]={...solved.wrist};
  const w=handWorld(state.pos,solved.wrist,view.yaw);r.worldHand=V(w.x,w.y,w.z);
 }
 const look=createDeviceLook();let pending=false,request=0,timeout=null,turnUntil=0,lastTick=0,lastUI=0,lastTracks=null,lastCameraOn=false,wasHidden=false,cameraReady=0,orientationMessage='Orientation off';
 const label=$('orient-status'),levelOption=$('level-look');
 function refreshLook(){
  $('orient').textContent=pending?'Cancel motion request':look.enabled?'Disable orientation':'Enable orientation';
  $('orient').setAttribute('aria-pressed',String(look.enabled));
  $('recenter').disabled=!deviceLookActive(look);label.textContent=orientationMessage;
 }
 const screenAngle=()=>Number.isFinite(window.screen?.orientation?.angle)?window.screen.orientation.angle:Number.isFinite(window.orientation)?window.orientation:0;
 function sensor(e){
  if(document.hidden)return;
  const oy=look.targetYaw,op=look.targetPitch,ready=deviceLookActive(look),now=performance.now();
  if(!updateDeviceLook(look,e,now,screenAngle(),view))return;
  if(ready&&Math.abs(look.targetYaw-oy)>.095)turnUntil=now+105;
  if(!ready){clearTimeout(timeout);orientationMessage=look.level?'Level calibrated · tilt to look':'Orientation active';turnUntil=now+300;refreshLook();}
 }
 function stopLook(message='Orientation off'){
  request++;pending=false;clearTimeout(timeout);window.removeEventListener('deviceorientation',sensor);enableDeviceLook(look,false,view);orientationMessage=message;refreshLook();
 }
 $('orient').onclick=async()=>{
  if(look.enabled||pending){stopLook();return;}
  const Orientation=window.DeviceOrientationEvent;
  if(!Orientation){orientationMessage='Motion sensors unavailable';refreshLook();return;}
  const id=++request;pending=true;orientationMessage='Requesting motion access…';refreshLook();
  try{
   if(typeof Orientation.requestPermission==='function'){const granted=await Orientation.requestPermission();if(id!==request)return;if(granted!=='granted'){stopLook('Motion permission denied');return;}}
   if(id!==request)return;
   pending=false;if(levelOption?.checked)view.pitch=0;enableDeviceLook(look,true,view,!!levelOption?.checked);orientationMessage='Hold device still to calibrate';refreshLook();
   window.addEventListener('deviceorientation',sensor,{passive:true});
   timeout=setTimeout(()=>{if(!look.ready)stopLook('No sensor data. Try again.');},5500);
  }catch{if(id===request)stopLook('Motion permission unavailable');}
 };
 $('recenter').onclick=()=>{if(look.level)view.pitch=0;recenterDeviceLook(look,view);turnUntil=performance.now()+250;orientationMessage='Orientation recentered';refreshLook();};
 function startRun(){
  if(!round)return;resetRoom(state);restartEscapeRound(round,maze);Object.assign(state.pos,round.spawn);
  resetGripToggle(gripToggle);view.yaw=round.spawnYaw;view.pitch=0;if(look.enabled)recenterDeviceLook(look,view);
  $('escape-overlay').hidden=true;turnUntil=performance.now()+200;mazeView.update(round);
 }
 if($('escape-start'))$('escape-start').onclick=startRun;
 $('room-reset').onclick=()=>{if(round){startRun();return;}if(runtime)runtime.reset();else{resetRoom(state);if(sandbox){if(backrooms){backrooms.reset();for(const sb of levelSandboxes)resetSandbox(sb);propLevel=0;sandbox=levelSandboxes[0];placeBackroomsProps();Object.assign(state.pos,backrooms.spawn);updatePropsView();}else resetSandbox(sandbox);}if(gripToggle)resetGripToggle(gripToggle);view.yaw=0;view.pitch=0;if(look.enabled)recenterDeviceLook(look,view);}turnUntil=performance.now()+200;};
 if(levelOption)levelOption.onchange=()=>{if(look.enabled){look.level=levelOption.checked;if(look.level)view.pitch=0;recenterDeviceLook(look,view);orientationMessage=look.level?'Level calibrated · tilt to look':'Orientation active';refreshLook();}};
 if($('climb-start'))$('climb-start').onclick=()=>{if(gripToggle)resetGripToggle(gripToggle);startAtClimbingWall(state);view.yaw=0;view.pitch=0;if(look.enabled)recenterDeviceLook(look,view);turnUntil=performance.now()+200;};
 if($('expand-view'))attachGameFullscreen({panel:container.closest('.room-panel'),button:$('expand-view'),onResize:resize});
 $('gain').oninput=()=>{$('gain-value').textContent=Number($('gain').value).toFixed(2)+'×';};
 if($('arm-response'))$('arm-response').oninput=()=>{$('arm-response-value').textContent=Math.round(Number($('arm-response').value)*100)+'%';};
 const rebase=()=>{if(look.enabled)invalidateDeviceLook(look,view);turnUntil=performance.now()+350;};
 window.addEventListener('orientationchange',rebase);window.screen?.orientation?.addEventListener?.('change',rebase);
 window.addEventListener('pagehide',()=>stopLook());document.addEventListener('visibilitychange',()=>{wasHidden=document.hidden;if(!document.hidden){rebase();lastTick=0;}});
 function resize(){const w=Math.max(1,container.clientWidth),h=Math.max(1,container.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();inspectCamera.aspect=w/h;inspectCamera.updateProjectionMatrix();}
 const observer=new ResizeObserver(resize);observer.observe(container);resize();refreshLook();
 if(relayMode)runtime=relayRuntime.createRelayRuntime({state,view,renderer,resetPlayer:p=>{resetRoom(state);Object.assign(state.pos,p);},recenter:()=>{if(look.enabled)recenterDeviceLook(look,view);}});
 const practiceKeys=new Set(),practiceTouch=new Map();let practicePulse=null,practiceDrag=null,virtualGrab=false,jumpPulse=false;
 function clearPractice(){practiceKeys.clear();practiceTouch.clear();practicePulse=null;practiceDrag=null;virtualGrab=false;jumpPulse=false;}
 if(!relayMode){
  const targets={KeyW:'forward',Space:backroomsMode?'jump':'forward',KeyS:'back',KeyA:'left',KeyD:'right'};
  for(const b of document.querySelectorAll('[data-practice-hold]')){
   const k=b.dataset.practiceHold;b.addEventListener('pointerdown',e=>{if(inspecting)return;e.preventDefault();b.setPointerCapture?.(e.pointerId);practiceTouch.set(e.pointerId,k);if(k==='grab-left'||k==='grab-right')virtualGrab=true;if(k==='jump')jumpPulse=true;else if(['forward','back','left','right'].includes(k))practicePulse=k;});
   const release=e=>practiceTouch.delete(e.pointerId);for(const name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,release);
  }
  window.addEventListener('keydown',e=>{
   if(inspecting||e.target?.matches?.('input,textarea,select')||e.target?.matches?.('button')&&e.code==='Space')return;
   if(!targets[e.code]&&!['ArrowLeft','ArrowRight','ArrowUp','PageUp','PageDown','ArrowDown','KeyQ','KeyE','KeyX','KeyZ','KeyC'].includes(e.code))return;
   e.preventDefault();practiceKeys.add(e.code);if(['KeyX','KeyZ',controllerMode?'ArrowUp':'ArrowDown'].includes(e.code))virtualGrab=true;if(!e.repeat&&targets[e.code]){if(targets[e.code]==='jump')jumpPulse=true;else practicePulse=targets[e.code];}
  });
  window.addEventListener('keyup',e=>practiceKeys.delete(e.code));window.addEventListener('blur',clearPractice);document.addEventListener('visibilitychange',clearPractice);
  renderer.domElement.style.touchAction='none';
  renderer.domElement.addEventListener('pointerdown',e=>{if(inspecting)return;practiceDrag={id:e.pointerId,x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture?.(e.pointerId);});
  renderer.domElement.addEventListener('pointermove',e=>{if(!practiceDrag||practiceDrag.id!==e.pointerId||inspecting)return;view.yaw-=(e.clientX-practiceDrag.x)*.0042;view.pitch=Math.max(-1.35,Math.min(1.13,view.pitch-(e.clientY-practiceDrag.y)*.0042));practiceDrag.x=e.clientX;practiceDrag.y=e.clientY;turnUntil=performance.now()+120;if(look.enabled)recenterDeviceLook(look,view);});
  const finish=e=>{if(practiceDrag?.id===e.pointerId)practiceDrag=null;};for(const name of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(name,finish);
 }
 function readPracticeAssist(dt){
  if(inspecting){clearPractice();return null;}
  const held=k=>[...practiceTouch.values()].includes(k);
  const turn=(held('turn-left')||practiceKeys.has('ArrowLeft')?1:0)-(held('turn-right')||practiceKeys.has('ArrowRight')?1:0),pitch=(held('look-up')||practiceKeys.has(controllerMode?'PageUp':'ArrowUp')?1:0)-(held('look-down')||practiceKeys.has('PageDown')?1:0);
  if(turn||pitch){view.yaw+=turn*dt*2.25;view.pitch=Math.max(-1.35,Math.min(1.13,view.pitch+pitch*dt*1.35));turnUntil=performance.now()+120;if(look.enabled)recenterDeviceLook(look,view);}
  const pulse=state.hop?null:practicePulse;if(pulse)practicePulse=null;
  const z=(held('forward')||practiceKeys.has('KeyW')||(!backroomsMode&&practiceKeys.has('Space'))||pulse==='forward'?1:0)-(held('back')||practiceKeys.has('KeyS')||pulse==='back'?1:0),
    x=(held('right')||practiceKeys.has('KeyD')||pulse==='right'?1:0)-(held('left')||practiceKeys.has('KeyA')||pulse==='left'?1:0);
  const climbL=held('climb-left')||practiceKeys.has('KeyQ'),climbR=held('climb-right')||practiceKeys.has('KeyE');
  const grabL=held('grab-left')||practiceKeys.has(controllerMode?'ArrowUp':'ArrowDown')||practiceKeys.has('KeyZ'),grabR=held('grab-right')||practiceKeys.has('KeyX');
  const jump=backroomsMode&&(jumpPulse||held('jump')||practiceKeys.has('Space'));jumpPulse=false;
  return {jump,yaw:x||z?view.yaw-Math.atan2(x,z):undefined,climb:false,climbButtons:{left:climbL,right:climbR,available:{left:climbL||climbR,right:climbL||climbR}},grabButtons:{left:grabL,right:grabR,available:{left:virtualGrab,right:virtualGrab}},gain:Math.min(1.65,Number($('gain').value)*.85)};
 }
 if($('toggle-touch')){$('toggle-touch').onchange=()=>container.classList.toggle('hide-touch',!$('toggle-touch').checked);$('toggle-touch').checked=matchMedia('(pointer:coarse)').matches;container.classList.toggle('hide-touch',!$('toggle-touch').checked);}
 if($('recenter-mini'))$('recenter-mini').onclick=()=>{if(look.enabled){if(look.level)view.pitch=0;recenterDeviceLook(look,view);turnUntil=performance.now()+250;orientationMessage='Orientation recentered';refreshLook();}};
 loading.hidden=true;
 const contactLabel=(k,c)=>{const e=$('contact-'+k);e.textContent=(k==='left'?'L':'R')+' · '+(c==='floor'?'planted':c==='wall'?'wall grip':c||'free');e.classList.toggle('active',c==='floor'||c==='wall'||!!c&&/holding|shadow-locked|grip closed/.test(c));};
 function update(input){
  const t=input.at,timing=frameTiming(t,lastTick||NaN),dt=timing.dt;lastTick=t;const turn=consumeDeviceLook(look,dt,view);view.yaw+=turn.yaw;view.pitch+=turn.pitch;
  const priorYaw=view.yaw,priorPitch=view.pitch;
  const assist=runtime?runtime.readAssist(input,dt):readPracticeAssist(dt),playing=!inspecting&&!input.inputPaused&&(runtime?runtime.canPlay():true);
  const canMove=playing&&!pending&&!wasHidden&&(!round||canEscapeMove(round));
  const turning=t<turnUntil||Math.hypot(turn.yaw,turn.pitch)>.09||Math.hypot(view.yaw-priorYaw,view.pitch-priorPitch)>.055;
  let result;
  if(state.horizontalFlip!==input.horizontalFlip||input.cameraOn!==lastCameraOn){for(const k of ['left','right']){rigs[k].live=createLiveArm();state.liveWrists[k]=null;}lastCameraOn=input.cameraOn;}
  const mode=backroomsMode&&controllerMode?'split':'dual';
  const ready=!!((input.trigger.left&&input.trigger.available?.left)||(input.trigger.right&&input.trigger.available?.right));
  const cameraControl=mode==='camera';
  cameraReady+=(Number(cameraControl&&ready&&playing&&!turning)-cameraReady)*(1-Math.exp(-dt*25));
  const shoulders=controllerMode?(input.shoulders??emptyButtons()):shoulderButtons(input.devices);
  const merge=(a,b)=>({left:!!(a.left||b?.left),right:!!(a.right||b?.right),available:{left:!!(a.available?.left||b?.available?.left),right:!!(a.available?.right||b?.available?.right)}});
  const padLive=controllerMode?Object.fromEntries(['left','right'].map(k=>[k,stepPadArm(rigs[k].pad,{side:k,stick:round?.disabled[k]?null:input.sticks?.[k],shoulder:{x:(k==='left'?-1:1)*MONKEY_SHOULDER.x,y:MONKEY_SHOULDER.y,z:MONKEY_SHOULDER.z},lengths:rigs[k].ik.lengths,dt,prepared:round?.disabled[k]||mode==='split'?0:state.buttonPush.ready,response:Number($('arm-response')?.value)||DEFAULT_ARM_RESPONSE,aimPrepared:$('aim-prepared')?.checked!==false})])):null;
  const rawGrabs=merge(controllerMode?(input.grabButtons??emptyButtons()):objectButtons(input.devices,input.grabAssignments),assist?.grabButtons);
  const grabs=gripToggle?stepGripToggle(gripToggle,rawGrabs,canMove,assist?.grabButtons):rawGrabs;
  if(round)for(const k of ['left','right'])if(round.disabled[k]){grabs[k]=false;gripToggle.closed[k]=false;}
  const buttonControl={mode,trigger:input.trigger,shoulders,enabled:canMove,...(controllerMode?{profile:'rhythm',readyTargets:Object.fromEntries(['left','right'].map(k=>[k,padLive[k].target]))}:{})};
  const jumpControl=mode==='split'?{...input.jumpButton,assist:!!assist?.jump,enabled:canMove}:null;
  const climbMode='auto';
  const climbControl=relayMode||escapeMode?null:{buttons:merge(shoulders,assist?.climbButtons),mode:climbMode,enabled:canMove};
  const timeline=motionTimeline(t,dt,input.samples,lastTracks,input.tracks);
  const allow=playing&&!turning&&!pending&&!wasHidden&&input.cameraOn;
  for(const sample of timeline){
   // Do not retroactively treat a pre-trigger image as a held-button push.
   const tr=sample.trigger?{left:!!(input.trigger.left&&sample.trigger.left),right:!!(input.trigger.right&&sample.trigger.right),available:{left:!!(input.trigger.available?.left&&sample.trigger.available?.left),right:!!(input.trigger.available?.right&&sample.trigger.available?.right)}}:input.trigger;
   result=roomStep(state,{...input,tracks:sample.tracks??{},trigger:tr,at:sample.at,yaw:view.yaw,dt:playing&&(!round||round.phase==='running')?sample.dt:0,allow,sensitivity:Number($('gain').value)*(round?escapeSpeedFactor(round):1),
    environment:relayMode?relayCore.relayEnvironment:(backrooms?.environment??maze?.environment??null),buttonControl,climbControl,jumpControl,dualReady:cameraControl,assist:sample.capture||!canMove?null:round&&assist?{...assist,gain:assist.gain*escapeSpeedFactor(round)}:assist,assistAllowed:canMove});
  }
  if(round){
   const before=round.captures;
   for(const subdt of timing.steps)stepEscapeRound(round,maze,{dt:subdt,player:state.pos,playerSpeed:result.speed,active:playing&&!pending&&!wasHidden});
   if(round.captures!==before){state.velocity.x=state.velocity.z=0;clearButtonPush(state.buttonPush);state.anchors={left:null,right:null};resetGripToggle(gripToggle);}
   if(round.phase==='won'||round.phase==='lost'){state.velocity.x=state.velocity.z=0;$('escape-overlay').hidden=false;$('escape-title').textContent=round.phase==='won'?'You escaped':'Caught';$('escape-description').textContent=round.phase==='won'?'You stayed out of its reach for two minutes.':'Try another route and use narrow passages to break line of sight.';$('escape-start').textContent='Play again';}
   mazeView.update(round);container.classList.toggle('shadow-caught',round.phase==='running'&&round.elapsed<round.freezeUntil);escapeAudio?.update(round,state.pos,view.yaw,playing&&!wasHidden&&!pending);
  }
  lastTracks=input.cameraOn?input.tracks:null;
  if(runtime)runtime.afterStep(result,input,dt,t,timing.raw);
  else if(!inspecting&&timing.raw>0&&timing.raw<.5){
   practiceTimes.push(timing.raw);if(practiceTimes.length>45)practiceTimes.shift();
   if(t-practiceQualityAt>1600&&practiceTimes.length>=12){
    practiceQualityAt=t;const rate=practiceTimes.length/practiceTimes.reduce((a,b)=>a+b,0);
    const next=rate<35?Math.max(.55,practiceQuality-.16):rate>54?Math.min(1,practiceQuality+.08):practiceQuality;
    if(Math.abs(next-practiceQuality)>.01){practiceQuality=next;renderer.setPixelRatio(Math.min(backroomsMode?1.6:1.25,window.devicePixelRatio||1)*practiceQuality);}
   }
  }
  syncFloorProps();hallsView?.update(state.pos);
  const baseY=backrooms?.nav.base??0;camera.position.set(state.pos.x,state.pos.y+baseY+ROOM.eye,state.pos.z);camera.rotation.set(view.pitch,view.yaw,0,'YXZ');
  for(const k of ['left','right']){
   let pose=state.visualHands[k],extension=result.extended[k],grip=!!(sandbox?.held[k]||state.anchors[k]?.type==='wall'||controllerMode&&grabs[k]);
   // A real or synthetic virtual plant supplies an exact world-space
   // wrist point. The two-bone rig bends as the body moves away.
   const cameraPose=cameraReady>.002?{target:readyWrist(k),weight:cameraReady*.84}:null;
   const sh={x:(k==='left'?-1:1)*MONKEY_SHOULDER.x,y:MONKEY_SHOULDER.y,z:MONKEY_SHOULDER.z};
   const marker=preciseMarker(input.tracks?.[k]);
   const rawHand=freshMarker(marker,t)?localHand(marker,input.neutral?.[k],input.facing,input.horizontalFlip):null;
   const aiGoal=input.cameraOn?fusedArmGoal(input.armObservations?.[k],marker,sh,rigs[k].ik.lengths,t,input.armReferences?.[k]):null;
   const tracked=input.cameraOn&&(!!rawHand||!!aiGoal||rigs[k].live.source!=='rest');
   const b=state.buttonPush,climbPose=state.climbing;
   const locked=!!round?.disabled[k];
   const actionPose=locked||inspecting?null:controllerMode?(result.poses[k]??null):trackedActionPose(result.poses[k]??cameraPose,result.buttonStatus?.phase,tracked,climbPose,b.active&&b.phase==='recover'?b.time/b.active.recoverTime:0);
   if(rigs[k].lockBand)rigs[k].lockBand.visible=locked;
   showArm(k,pose,locked?false:grip,locked?null:state.anchors[k],extension,dt,inspecting&&!input.cameraOn&&!controllerMode,state.visualMemory[k]?.mode,actionPose,aiGoal,marker,rawHand?bodyTrackedWrist(rawHand):null,t,input.cameraOn,padLive?.[k]);
  }
  if(sandbox){
   const floor=backrooms?.activeFloor(),stairs=backrooms?.nav.stair;
   const objectEnv=floor?{...floor,resolveHeld:(a,b,r)=>floor.resolve(a,b,r,true)}:null;
   const carrying=stairs?sandbox.objects.filter(o=>o.holder):[];
   stepSandbox(sandbox,{bounds:floor?.bounds??ROOM,environment:objectEnv,dt,player:state.pos,yaw:view.yaw,hands:{left:rigs.left.worldHand,right:rigs.right.worldHand},buttons:grabs,anchors:state.anchors,enabled:playing&&!wasHidden});
   // A released prop on a stair is placed at the nearest safe landing so
   // objects cannot become irretrievably trapped beneath the stair shaft.
   if(stairs)for(const o of carrying){if(o.holder)continue;const dest=backrooms.nav.base>RISE/2?1:0,sign=Math.sign(stairs.z1-stairs.z0),z=dest===0?stairs.z0-sign*.65:stairs.z1+sign*.65;
    o.pos={x:stairs.x,y:o.r,z};o.velocity={x:0,y:0,z:0};if(dest!==propLevel){sandbox.objects.splice(sandbox.objects.indexOf(o),1);o.level=dest;levelSandboxes[dest].objects.push(o);}
   }
   if(backrooms)updatePropsView();else propView.update(sandbox.objects,sandbox.targets);
  }
  if(stage)stage.update(runtime.game,state.pos,view,dt,t,rigs.left.worldHand,runtime.flashlight());
  if(inspecting){
   avatar.group.position.set(0,0,0);avatar.group.rotation.set(0,0,0);
   // Fit the whole model on both portrait and landscape screens.
   const distance=Math.max(2.9,2.8/Math.max(.62,inspectCamera.aspect));
   inspectCamera.position.set(-distance*.28,1.47,-distance);inspectCamera.lookAt(0,.91,0);
   renderer.render(inspectScene,inspectCamera);
  }else{
   avatar.group.position.set(state.pos.x,state.pos.y+baseY,state.pos.z);avatar.group.rotation.set(0,view.yaw,0);
   renderer.render(scene,camera);
  }
  if(t-lastUI>100){lastUI=t;if($('recenter-mini'))$('recenter-mini').hidden=!deviceLookActive(look);$('room-travel').textContent=(backrooms?(backrooms.nav.stair?'Stairs':'Floor '+(backrooms.nav.level+1))+' · ':'')+state.travel.toFixed(1)+' m · '+result.speed.toFixed(1)+' m/s · '+result.hopCount+' pushes'+(sandbox&&state.climbing?' · '+state.pos.y.toFixed(1)+' m up':'');
   contactLabel('left',round?.disabled.left?'shadow-locked':sandbox?.held.left?'holding object':result.contacts.left??(round?.disabled.left?'shadow-locked':gripToggle?.closed.left?'grip closed':null)??(sandbox?.targets?.left?'object in reach':null));contactLabel('right',round?.disabled.right?'shadow-locked':sandbox?.held.right?'holding object':result.contacts.right??(round?.disabled.right?'shadow-locked':gripToggle?.closed.right?'grip closed':null)??(sandbox?.targets?.right?'object in reach':null));
   if(gripToggle)for(const k of ['left','right']){const b=document.querySelector('[data-practice-hold="grab-'+k+'"]');b?.setAttribute('aria-pressed',String(gripToggle.closed[k]));}
   if(round){const seconds=Math.ceil(round.remaining);$('room-travel').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')+' · '+(3-round.captures)+' chances';}
   const status=result.buttonStatus;
   $('room-status').textContent=input.inputPaused?'Mapping controller · movement paused':round?(round.eventUntil>round.elapsed?round.event:round.alert):turning?'Turning · live controls':result.climbStatus?.active?(result.climbStatus.waiting?'Raise then lower the controller slightly':result.climbStatus.phase==='reach'?'Reaching up':result.climbStatus.phase==='pull'?'Wall grip · pulling up':'Climb · alternate R and L'):state.climbing?'Climb contact':state.jump.active?'Jumping':status?.phase==='down'?(mode==='split'?'Pushing palm down':'Hands pushing down'):status?.phase==='plant'?(status.boost?'Two-hand boost!':'Palms contacting floor'):status?.phase==='recover'?'Hands recovering':result.hopping?'Momentum · '+result.hopCount+' pushes':status?.armed?(mode==='dual'?'Both hands ready · press ZL':mode==='opposite'?'Both hands ready · press opposite trigger':'Both hands ready · press L or R'):status&&!status.connected?(mode==='split'?'Connect Joy-Con · check controller setup':'Connect both Joy-Cons · check controller setup'):status?(mode==='split'?'ZL · left push  /  ZR · right push  /  B · jump':mode==='dual'?'Press ZR to raise both hands':'Press ZL or ZR to prepare both hands'):result.contacts.left==='floor'||result.contacts.right==='floor'?'Palm planted · '+result.hopCount+' pushes':result.contacts.left||result.contacts.right?'Grip ready · short downward push':!input.cameraOn?'Touch / keyboard mode':!input.trigger.available?.left&&!input.trigger.available?.right?'Connect Joy-Cons and press a button':!state.hands.left&&!state.hands.right?'Holding arm pose · waiting for camera':'Hold either ZL or ZR · short downward push';
  }
 }
 return {update};
}
