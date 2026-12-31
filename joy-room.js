import {attachGameFullscreen} from './fullscreen-core.js';
import {createDeviceLook,enableDeviceLook,updateDeviceLook,consumeDeviceLook,recenterDeviceLook,invalidateDeviceLook,deviceLookActive} from './device-look-core.js';
import {createRoomState,resetRoom,startAtClimbingWall,roomStep,ROOM,handWorld,rotateLocal,visualWrist,extendedWrist} from './joy-room-core.js?v=5';
import {createStableArm,solveStableArm} from './stable-arm-core.js';
import {createMonkeyAvatar,MONKEY_SHOULDER} from './monkey-avatar.js?v=2';
import {frameTiming} from './relay-frame-core.js';
const $=id=>document.getElementById(id);
export async function createJoyRoom(){
 const container=$('room-view'),loading=$('room-load'),relayMode=document.body.dataset.world==='relay';
 let THREE,renderer,relayCore,relayView,relayRuntime,stage,runtime;
 try{THREE=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');if(relayMode){[relayCore,relayView,relayRuntime]=await Promise.all([import('./relay-core.js?v=2'),import('./relay-view.js?v=2'),import('./relay-runtime.js?v=3')]);}renderer=new THREE.WebGLRenderer({antialias:!relayMode,powerPreference:'high-performance'});}
 catch(e){loading.textContent='The 3D room could not start. Reload in Safari with WebGL enabled. Camera tracking is still available below.';throw e;}
 renderer.domElement.setAttribute('aria-label',relayMode?'3D Relay Station expedition':'3D controller movement practice room');
 renderer.setPixelRatio(Math.min(relayMode?1.25:1.6,window.devicePixelRatio||1));renderer.setClearColor('#c3b778');renderer.outputColorSpace=THREE.SRGBColorSpace;container.prepend(renderer.domElement);
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(77,1,.045,60);
 const V=(x,y,z)=>new THREE.Vector3(x,y,z),state=createRoomState(),view={yaw:0,pitch:-.12};
 if(relayMode){stage=relayView.createRelayView(THREE,scene);Object.assign(state.pos,relayCore.SPAWN);}
 else{
 scene.background=new THREE.Color('#d5c48e');scene.fog=new THREE.Fog('#c8b87c',16,35);
 scene.add(new THREE.HemisphereLight('#fff6da','#6c6749',2.2));
 const sun=new THREE.DirectionalLight('#fff2cd',1.8);sun.position.set(-4,7,2);scene.add(sun);
 const materials={
  wall:new THREE.MeshStandardMaterial({color:'#d7bb65',roughness:.85}),
  floor:new THREE.MeshStandardMaterial({color:'#a89d6e',roughness:.92}),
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
 for(const x of [ROOM.minX+.04,ROOM.maxX-.04])box(.10,.17,length,x,.085,0,materials.trim);
 for(const z of [ROOM.minZ+.04,ROOM.maxZ-.04])box(width,.17,.10,0,.085,z,materials.trim);
 const grid=new THREE.GridHelper(18,18,'#80744b','#c3b789');grid.position.y=.005;scene.add(grid);
 // Floor distance markings and a goal marker make even short pushes visible.
 for(let z=5;z>=-6;z-=2){box(1.5,.012,.07,0,.008,z,materials.marker);}
 for(const x of [-4.8,4.8])for(let z=-6;z<=6;z+=3){box(.06,.015,.55,x,.009,z,materials.trim);}
 for(let z=-6;z<=6;z+=4){box(2.3,.11,1.0,0,wallH-.14,z,materials.white);}
 const ring=new THREE.Mesh(new THREE.RingGeometry(.62,.71,48),materials.marker);ring.rotation.x=-Math.PI/2;ring.position.set(0,.016,1);scene.add(ring);
 const pad=box(4.5,4.1,.12,0,2.14,ROOM.minZ+.06,materials.panel);
 for(let y=.42;y<=4.0;y+=.48){box(4.1,.095,.12,0,y,ROOM.minZ+.16,materials.rail);}
 // Text on the climbing panel is part of the original environment.
 const signCanvas=document.createElement('canvas');signCanvas.width=512;signCanvas.height=128;
 const sc=signCanvas.getContext('2d');sc.fillStyle='#223b35';sc.fillRect(0,0,512,128);sc.fillStyle='#f4eed5';sc.font='bold 34px system-ui';sc.textAlign='center';sc.fillText('CLIMB PRACTICE',256,53);sc.font='24px system-ui';sc.fillText('GRIP • PULL DOWN',256,93);
 const signTex=new THREE.CanvasTexture(signCanvas);signTex.colorSpace=THREE.SRGBColorSpace;
 box(3.05,.76,.03,0,4.1,ROOM.minZ+.22,new THREE.MeshBasicMaterial({map:signTex}));
 // Small pillars away from the travel lane, only decorative.
 for(const x of [-5.6,5.6])for(const z of [-5,4]){box(.35,wallH,.4,x,wallH/2,z,materials.trim);box(.65,.14,.65,x,.07,z,materials.dark);}
 }
 const avatar=createMonkeyAvatar(THREE),rigs=avatar.rigs;
 scene.add(avatar.group);
 const inspectScene=new THREE.Scene(),inspectCamera=new THREE.PerspectiveCamera(47,1,.045,60);
 inspectScene.background=new THREE.Color('#26392c');inspectCamera.layers.enable(1);
 inspectScene.add(new THREE.HemisphereLight('#fff4d7','#526b4c',2.4));
 const keyLight=new THREE.DirectionalLight('#fff6df',2.3);keyLight.position.set(-3,4,-4);inspectScene.add(keyLight);
 const rimLight=new THREE.DirectionalLight('#8dcb96',1.2);rimLight.position.set(3,2,3);inspectScene.add(rimLight);
 const displayFloor=new THREE.Mesh(new THREE.CircleGeometry(2,48),new THREE.MeshStandardMaterial({color:'#344c39',roughness:1}));displayFloor.rotation.x=-Math.PI/2;displayFloor.position.y=.01;inspectScene.add(displayFloor);
 let inspecting=false;
 function setInspect(value){
  inspecting=!!value;container.classList.toggle('avatar-inspect',inspecting);
  $('avatar-view').textContent=inspecting?'Return to first person':'Inspect avatar';$('avatar-view').setAttribute('aria-pressed',String(inspecting));
  $('avatar-close').hidden=!inspecting;runtime?.setInspect(inspecting);
  (inspecting?inspectScene:scene).add(avatar.group);
  inspectCamera.aspect=camera.aspect;inspectCamera.updateProjectionMatrix();
 }
 $('avatar-view').onclick=()=>setInspect(!inspecting);$('avatar-close').onclick=()=>setInspect(false);
 for(const k of ['left','right'])rigs[k].ik=createStableArm({upper:.73,lower:.72});
 function showArm(side,pose,grip,contact,extension,dt,previewPose=false){
  const r=rigs[side],sign=side==='left'?-1:1,shoulderLocal={x:sign*MONKEY_SHOULDER.x,y:MONKEY_SHOULDER.y,z:MONKEY_SHOULDER.z};
  // Same tracked wrist, reach limits and elbow solver as the movement rig.
  const target=previewPose?{x:sign*1.02,y:.38,z:-.32}:visualWrist(pose,{aspect:camera.aspect,pitch:view.pitch,fov:camera.fov});
  const desired=handWorld(state.pos,target,view.yaw);
  if(!relayMode&&!previewPose){desired.x=Math.max(ROOM.minX+.13,Math.min(ROOM.maxX-.13,desired.x));desired.z=Math.max(ROOM.minZ+.12,Math.min(ROOM.maxZ-.12,desired.z));}
  const measured=rotateLocal({x:desired.x-state.pos.x,y:desired.y-state.pos.y,z:desired.z-state.pos.z},-view.yaw);
  const end=extendedWrist(shoulderLocal,measured,r.ik.lengths.upper+r.ik.lengths.lower,extension);
  const solved=solveStableArm(r.ik,shoulderLocal,end,{x:sign*.6,y:-.8,z:.15},dt||1/60,sign);
  r.update(solved,grip,dt||1/60,contact&&!inspecting);
  const w=handWorld(state.pos,solved.wrist,view.yaw);r.worldHand=V(w.x,w.y,w.z);
 }
 const look=createDeviceLook();let pending=false,request=0,timeout=null,turnUntil=0,lastTick=0,lastUI=0,wasHidden=false,orientationMessage='Orientation off';
 const label=$('orient-status');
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
  if(ready&&Math.hypot(look.targetYaw-oy,look.targetPitch-op)>.095)turnUntil=now+105;
  if(!ready){clearTimeout(timeout);orientationMessage='Orientation active';turnUntil=now+300;refreshLook();}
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
   pending=false;enableDeviceLook(look,true,view);orientationMessage='Hold device still to calibrate';refreshLook();
   window.addEventListener('deviceorientation',sensor,{passive:true});
   timeout=setTimeout(()=>{if(!look.ready)stopLook('No sensor data. Try again.');},5500);
  }catch{if(id===request)stopLook('Motion permission unavailable');}
 };
 $('recenter').onclick=()=>{recenterDeviceLook(look,view);turnUntil=performance.now()+250;orientationMessage='Orientation recentered';refreshLook();};
 $('room-reset').onclick=()=>{if(runtime)runtime.reset();else resetRoom(state);turnUntil=performance.now()+200;};
 if($('climb-start'))$('climb-start').onclick=()=>{startAtClimbingWall(state);turnUntil=performance.now()+200;};
 if($('expand-view'))attachGameFullscreen({panel:container.closest('.room-panel'),button:$('expand-view'),onResize:resize});
 $('gain').oninput=()=>{$('gain-value').textContent=Number($('gain').value).toFixed(2)+'×';};
 const rebase=()=>{if(look.enabled)invalidateDeviceLook(look,view);turnUntil=performance.now()+350;};
 window.addEventListener('orientationchange',rebase);window.screen?.orientation?.addEventListener?.('change',rebase);
 window.addEventListener('pagehide',()=>stopLook());document.addEventListener('visibilitychange',()=>{wasHidden=document.hidden;if(!document.hidden){rebase();lastTick=0;}});
 function resize(){const w=Math.max(1,container.clientWidth),h=Math.max(1,container.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();inspectCamera.aspect=w/h;inspectCamera.updateProjectionMatrix();}
 const observer=new ResizeObserver(resize);observer.observe(container);resize();refreshLook();
 if(relayMode)runtime=relayRuntime.createRelayRuntime({state,view,renderer,resetPlayer:p=>{resetRoom(state);Object.assign(state.pos,p);},recenter:()=>{if(look.enabled)recenterDeviceLook(look,view);}});
 loading.hidden=true;
 const contactLabel=(k,c)=>{const e=$('contact-'+k);e.textContent=(k==='left'?'L':'R')+' · '+(c==='floor'?'ready':c||'free');e.classList.toggle('active',!!c);};
 function update(input){
  const t=input.at,timing=frameTiming(t,lastTick||NaN),dt=timing.dt;lastTick=t;const turn=consumeDeviceLook(look,dt,view);view.yaw+=turn.yaw;view.pitch+=turn.pitch;
  const turning=t<turnUntil||Math.hypot(turn.yaw,turn.pitch)>.09;
  const assist=runtime?.readAssist(input,dt),playing=!inspecting&&(runtime?runtime.canPlay():true);
  let result;
  for(const subDt of timing.steps){
   result=roomStep(state,{...input,yaw:view.yaw,dt:playing?subDt:0,allow:playing&&!turning&&!pending&&!wasHidden&&input.cameraOn,sensitivity:Number($('gain').value),
    environment:relayMode?relayCore.relayEnvironment:null,assist,assistAllowed:playing&&!wasHidden});
  }
  if(runtime)runtime.afterStep(result,input,dt,t,timing.raw);
  camera.position.set(state.pos.x,state.pos.y+ROOM.eye,state.pos.z);camera.rotation.set(view.pitch,view.yaw,0,'YXZ');
  for(const k of ['left','right']){
   let pose=state.visualHands[k],extension=result.extended[k],grip=!!(input.trigger?.[k]&&input.trigger?.available?.[k]);
   // Touch-only hops receive a small animated push for feedback. Actual tracked
   // controller wrists remain untouched and always take precedence.
   if(relayMode&&!input.cameraOn&&state.hop?.assist&&k===(state.hopCount%2?'left':'right')){
    const a=Math.sin(Math.PI*Math.min(1,state.hop.elapsed/state.hop.duration));pose={...pose,y:pose.y-.15*a,z:pose.z-.13*a};extension=Math.max(extension,a*.84);
   }
   showArm(k,pose,grip,result.contacts[k],extension,dt,inspecting&&!input.cameraOn);
  }
  if(stage)stage.update(runtime.game,state.pos,view,dt,t,rigs.left.worldHand,runtime.flashlight());
  if(inspecting){
   avatar.group.position.set(0,0,0);avatar.group.rotation.set(0,0,0);
   // Fit the whole model on both portrait and landscape screens.
   const distance=Math.max(2.9,2.8/Math.max(.62,inspectCamera.aspect));
   inspectCamera.position.set(-distance*.28,1.47,-distance);inspectCamera.lookAt(0,.91,0);
   renderer.render(inspectScene,inspectCamera);
  }else{
   avatar.group.position.set(state.pos.x,state.pos.y,state.pos.z);avatar.group.rotation.set(0,view.yaw,0);
   renderer.render(scene,camera);
  }
  if(t-lastUI>100){lastUI=t;$('room-travel').textContent=state.travel.toFixed(1)+' m';
   contactLabel('left',result.contacts.left);contactLabel('right',result.contacts.right);
   $('room-status').textContent=turning?'Turning · movement paused':state.climbing?'Climb contact':result.hopping?'Hopping · '+result.hopCount:result.contacts.left||result.contacts.right?'Arm extended · push down':!input.cameraOn?(relayMode?'Touch / keyboard mode':'Start camera below'):!input.trigger.available?.left&&!input.trigger.available?.right?'Connect Joy-Cons and press a button':!state.hands.left&&!state.hands.right?'Searching for controllers…':'Hold ZL or ZR · short downward push';
  }
 }
 return {update};
}
