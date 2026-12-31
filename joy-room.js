import {createDeviceLook,enableDeviceLook,updateDeviceLook,consumeDeviceLook,recenterDeviceLook,invalidateDeviceLook,deviceLookActive} from './device-look-core.js';
import {createRoomState,resetRoom,roomStep,ROOM,handWorld,rotateLocal} from './joy-room-core.js';
const $=id=>document.getElementById(id);
export async function createJoyRoom(){
 const container=$('room-view'),loading=$('room-load');
 let THREE,renderer;
 try{THREE=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});}
 catch(e){loading.textContent='The 3D room could not start. Reload in Safari with WebGL enabled. Camera tracking is still available below.';throw e;}
 renderer.domElement.setAttribute('aria-label','3D controller movement practice room');
 renderer.setPixelRatio(Math.min(1.6,window.devicePixelRatio||1));renderer.setClearColor('#c3b778');renderer.outputColorSpace=THREE.SRGBColorSpace;container.prepend(renderer.domElement);
 loading.hidden=true;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(77,1,.045,60);
 scene.background=new THREE.Color('#d5c48e');scene.fog=new THREE.Fog('#c8b87c',16,35);
 scene.add(new THREE.HemisphereLight('#fff6da','#6c6749',2.2));
 const sun=new THREE.DirectionalLight('#fff2cd',1.8);sun.position.set(-4,7,2);scene.add(sun);
 const V=(x,y,z)=>new THREE.Vector3(x,y,z),state=createRoomState(),view={yaw:0,pitch:-.12};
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
 const rigs={};const cylinder=new THREE.CylinderGeometry(.085,.10,1,12),elbowGeo=new THREE.SphereGeometry(.102,12,8),handGeo=new THREE.SphereGeometry(1,16,12),contactGeo=new THREE.SphereGeometry(.055,10,7);
 for(const side of ['left','right']){
  const tone=side==='left'?'#65a9cf':'#dd927d',sleeve=new THREE.MeshStandardMaterial({color:tone,roughness:.68}),glove=new THREE.MeshStandardMaterial({color:tone,roughness:.66}),grip=new THREE.MeshStandardMaterial({color:'#d5eba0',emissive:'#4a6321',emissiveIntensity:.3,roughness:.7});
  const upper=new THREE.Mesh(cylinder,sleeve),lower=new THREE.Mesh(cylinder,sleeve),joint=new THREE.Mesh(elbowGeo,sleeve),hand=new THREE.Mesh(handGeo,glove),contact=new THREE.Mesh(contactGeo,grip);
  hand.scale.set(.125,.095,.17);scene.add(upper,lower,joint,hand,contact);rigs[side]={upper,lower,joint,hand,contact,glove,grip};
 }
 const up=V(0,1,0);
 function connect(mesh,a,b){const vec=b.clone().sub(a);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.scale.set(1,Math.max(.001,vec.length()),1);mesh.quaternion.setFromUnitVectors(up,vec.normalize());}
 function showArm(side,pose,grip,contact){
  const r=rigs[side];for(const m of [r.upper,r.lower,r.joint,r.hand])m.visible=!!pose;r.contact.visible=!!pose&&!!contact;if(!pose)return;
  const sign=side==='left'?-1:1,shoulderLocal={x:sign*.28,y:1.18,z:.06};
  const a=handWorld(state.pos,shoulderLocal,view.yaw),end=handWorld(state.pos,pose,view.yaw);
  if(contact==='floor')end.y=.12;
  if(contact==='wall')end.z=ROOM.minZ+.19;
  end.x=Math.max(ROOM.minX+.13,Math.min(ROOM.maxX-.13,end.x));end.z=Math.max(ROOM.minZ+.12,Math.min(ROOM.maxZ-.12,end.z));
  const shoulder=V(a.x,a.y,a.z),wrist=V(end.x,end.y,end.z),diff=wrist.clone().sub(shoulder);
  const el=shoulder.clone().lerp(wrist,.53),out=rotateLocal({x:sign*.16,y:-.12,z:.025},view.yaw);
  // Bend less as the arm approaches full reach, avoiding unnatural sharp bends.
  const bend=Math.max(.06,1-Math.min(1,diff.length()/1.72));el.addScaledVector(V(out.x,out.y,out.z),bend);
  connect(r.upper,shoulder,el);connect(r.lower,el,wrist);r.joint.position.copy(el);
  r.hand.position.copy(wrist);r.hand.rotation.set(contact==='floor'?0:.18,view.yaw,0);
  r.hand.material=grip?r.grip:r.glove;r.contact.position.copy(wrist);r.contact.position.y+=.16;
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
  if(ready&&Math.hypot(look.targetYaw-oy,look.targetPitch-op)>.0145)turnUntil=now+200;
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
 $('room-reset').onclick=()=>{resetRoom(state);turnUntil=performance.now()+200;};
 $('gain').oninput=()=>{$('gain-value').textContent=Number($('gain').value).toFixed(2)+'×';};
 const rebase=()=>{if(look.enabled)invalidateDeviceLook(look,view);turnUntil=performance.now()+350;};
 window.addEventListener('orientationchange',rebase);window.screen?.orientation?.addEventListener?.('change',rebase);
 window.addEventListener('pagehide',()=>stopLook());document.addEventListener('visibilitychange',()=>{wasHidden=document.hidden;if(!document.hidden){rebase();lastTick=0;}});
 function resize(){const w=Math.max(1,container.clientWidth),h=Math.max(1,container.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
 const observer=new ResizeObserver(resize);observer.observe(container);resize();refreshLook();
 const contactLabel=(k,c)=>{const e=$('contact-'+k);e.textContent=(k==='left'?'L':'R')+' · '+(c||'free');e.classList.toggle('active',!!c);};
 function update(input){
  const t=input.at,dt=lastTick?Math.min(.055,Math.max(0,(t-lastTick)/1000)):0;lastTick=t;const turn=consumeDeviceLook(look,dt,view);view.yaw+=turn.yaw;view.pitch+=turn.pitch;
  const turning=t<turnUntil||Math.hypot(turn.yaw,turn.pitch)>.008;
  const result=roomStep(state,{...input,yaw:view.yaw,dt,allow:!turning&&!pending&&!wasHidden&&input.cameraOn,sensitivity:Number($('gain').value)});
  camera.position.set(state.pos.x,state.pos.y+ROOM.eye,state.pos.z);camera.rotation.set(view.pitch,view.yaw,0,'YXZ');
  for(const k of ['left','right'])showArm(k,state.hands[k],input.trigger?.[k],result.contacts[k]);
  renderer.render(scene,camera);
  if(t-lastUI>100){lastUI=t;$('room-travel').textContent=state.travel.toFixed(1)+' m';
   contactLabel('left',result.contacts.left);contactLabel('right',result.contacts.right);
   $('room-status').textContent=turning?'Turning · movement paused':state.climbing?'Climb contact':result.contacts.left||result.contacts.right?'Surface contact':!input.cameraOn?'Start camera below':!input.trigger.available?.left||!input.trigger.available?.right?'Map triggers below':!state.hands.left&&!state.hands.right?'Calibrate controllers below':'Hold a trigger near a surface';
  }
 }
 return {update};
}
