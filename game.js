// Original webcam-driven physics test. Camera frames remain local.
import {assignHands,createHandIdentity,armElbow,palmSize,strokeSpeed,adaptivePoint,stableGrip,damp,predictPoint,createClapState,clapPalm,updateClap,visibleHandPoint,restingHandTarget,worldPalmMetrics} from './tracking-core.js?v=0.5.8';
import {BODY_CONNECTIONS,createBodyState,updateBody,calibrateBody,bodyArm,poseHandSlots,mapBodyPoint,getJoint} from './pose-core.js?v=0.5.8';
import {createLegWalk,resetLegWalk,updateLegWalk,consumeLegDistance,legWalkLabel} from './leg-core.js?v=0.5.8';
import {createRangeState,chooseTrackingRegion,pixelRegion,mapFrameLandmarks,handInputWidth,FULL_FRAME,isFullFrame} from './range-core.js?v=0.5.8';
import {circlePose,createCircleDrag,cancelCircleDrag,updateCircleDrag,consumeCircleDrag} from './drag-core.js?v=0.5.8';
import {createHandPose,updateHandPose,sampleHandPose,createWristDepth,wristDepth,fitTrackedWrist} from './hand-pose-core.js?v=0.5.8';
import {openLink} from './pair-link.js?v=0.5.8';
import {decode,PROTOCOL} from './pair-core.js?v=0.5.8';
import {armDirections,articulatedArm,fitVisibleArm} from './arm-rig-core.js?v=0.5.8';
import {createBodyMotion,resetBodyMotion,updateBodyMotion,consumeBodyJump,crouchAmount,consumeHeadSteering} from './body-motion-core.js?v=0.5.8';
import {handsOverlap,recordMotion,throwVelocity,metricGrip} from './interaction-core.js?v=0.5.8';
import {fullBodyPoints,torsoLean} from './full-body-core.js?v=0.5.8';
const $=id=>document.getElementById(id);
const CDN='https://cdn.jsdelivr.net/npm/';
let THREE,C;
try {
  [THREE,C]=await Promise.all([
    import(CDN+'three@0.160.0/build/three.module.js'),
    import(CDN+'cannon-es@0.20.0/dist/cannon-es.js')
  ]);
  boot();
} catch(err) {
  console.error(err);
  $('status').textContent='Game failed to initialize';
  $('loadingError').textContent='The game libraries or WebGL could not load. Check your connection and refresh.';
}
function boot(){
 const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), clamp=THREE.MathUtils.clamp;
 const scene=new THREE.Scene();scene.background=new THREE.Color(0xe1c757);scene.fog=new THREE.Fog(0xdac263,23,44);
 const camera=new THREE.PerspectiveCamera(71,innerWidth/innerHeight,.035,65);
 camera.rotation.order='YXZ';
 const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));renderer.setSize(innerWidth,innerHeight);
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
 $('game').append(renderer.domElement);
 const world=new C.World({gravity:new C.Vec3(0,-9.81,0)});world.broadphase=new C.SAPBroadphase(world);world.solver.iterations=10;world.allowSleep=true;
 const surface=new C.Material('surface'), movable=new C.Material('movable'), rubber=new C.Material('rubber');
 world.addContactMaterial(new C.ContactMaterial(surface,movable,{friction:.58,restitution:.12}));
 world.addContactMaterial(new C.ContactMaterial(surface,rubber,{friction:.7,restitution:.69}));
 world.addContactMaterial(new C.ContactMaterial(movable,movable,{friction:.42,restitution:.17}));
 world.addContactMaterial(new C.ContactMaterial(rubber,movable,{friction:.52,restitution:.53}));
 const mat=(color,roughness=.75,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
 const wall=mat(0xe0bd29,.8),floor=mat(0xcba622,.85),ceiling=mat(0xf1d266,.8),trim=mat(0xa78d37),edge=mat(0xf9dc72),dark=mat(0x37372b,.65),tableMat=mat(0xb7a36b),steel=mat(0x6a6654,.46,.24);
 const objects=[],obstacles=[];
 function meshBox(x,y,z,w,h,d,m,shadow=true){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);mesh.castShadow=shadow;mesh.receiveShadow=true;scene.add(mesh);return mesh;}
 function physicalBox(x,y,z,w,h,d,m,{mass=0,walkBlock=false,name='Crate',material=movable}={}){
  const mesh=meshBox(x,y,z,w,h,d,m);const body=new C.Body({mass,material:mass?material:surface,shape:new C.Box(new C.Vec3(w/2,h/2,d/2)),position:new C.Vec3(x,y,z),linearDamping:.11,angularDamping:.26});
  world.addBody(body);if(walkBlock)obstacles.push({x,z,w,d,top:y+h/2});
  if(mass)objects.push({name,mesh,body,start:V(x,y,z),half:V(w/2,h/2,d/2),radius:Math.max(w,h,d)/2,holder:null,mass});
  return mesh;
 }
 function ball(x,y,z,r,color,name,mass=.55){const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,24,16),mat(color,.52));mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);const body=new C.Body({mass,material:rubber,shape:new C.Sphere(r),position:new C.Vec3(x,y,z),linearDamping:.09,angularDamping:.12});world.addBody(body);objects.push({name,mesh,body,start:V(x,y,z),half:V(r,r,r),radius:r,holder:null,mass});return mesh;}
 // Room shell (30 x 30 m) and collision planes.
 physicalBox(0,-.19,0,30,.38,30,floor); physicalBox(0,5.2,0,30,.4,30,ceiling);
 physicalBox(0,2.5,-15.15,30,5,.3,wall);physicalBox(0,2.5,15.15,30,5,.3,wall);
 physicalBox(-15.15,2.5,0,.3,5,30,wall);physicalBox(15.15,2.5,0,.3,5,30,wall);
 // Wall seams and lower skirting give the yellow expanse a readable scale.
 for(let n=-14;n<=14;n+=2){
  meshBox(n,2.5,-14.985,.021,4.95,.022,trim,false);meshBox(n,2.5,14.985,.021,4.95,.022,trim,false);
  meshBox(-14.985,2.5,n,.022,4.95,.021,trim,false);meshBox(14.985,2.5,n,.022,4.95,.021,trim,false);
  meshBox(n,.005,0,.018,.012,29.9,trim,false);meshBox(0,.005,n,29.9,.012,.018,trim,false);
 }
 for(const z of [-14.96,14.96])meshBox(0,.13,z,30,.26,.075,trim,false);
 for(const x of [-14.96,14.96])meshBox(x,.13,0,.075,.26,30,trim,false);
 scene.add(new THREE.HemisphereLight(0xfff2c8,0xa99a4a,2.0));
 const key=new THREE.DirectionalLight(0xfff7df,2.5);key.position.set(-4,9,6);key.castShadow=true;key.shadow.mapSize.set(1536,1536);Object.assign(key.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:.3,far:30});key.shadow.bias=-.0004;key.shadow.normalBias=.025;scene.add(key);
 const emissive=new THREE.MeshStandardMaterial({color:0xfff6ce,emissive:0xffe7a1,emissiveIntensity:1.25});
 for(let x=-12;x<=12;x+=6)for(let z=-12;z<=12;z+=6){meshBox(x,4.97,z,2.1,.07,.64,steel,false);meshBox(x,4.92,z,1.96,.035,.48,emissive,false);}
 function label(text,x,y,z,rotation=0){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;const g=canvas.getContext('2d');g.fillStyle='#31301e';g.fillRect(0,0,512,160);g.strokeStyle='#f7d96c';g.lineWidth=4;g.strokeRect(8,8,496,144);g.fillStyle='#fbe285';g.font='bold 45px monospace';g.textAlign='center';g.textBaseline='middle';g.fillText(text,256,80);
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Mesh(new THREE.PlaneGeometry(3.2,1),new THREE.MeshBasicMaterial({map:t}));s.position.set(x,y,z);s.rotation.y=rotation;scene.add(s);
 }
 label('MOTION LAB',0,3.1,-14.98);
 label('PHYSICS TEST',-14.98,3.1,0,Math.PI/2);
 function table(x,z,w,d,h=.84){
  physicalBox(x,h,z,w,.16,d,tableMat,{walkBlock:true});
  for(const dx of [-w/2+.15,w/2-.15])for(const dz of [-d/2+.15,d/2-.15])physicalBox(x+dx,h/2-.04,z+dz,.13,h-.08,.13,steel);
  meshBox(x,h+.083,z,w-.08,.012,d-.08,edge,false);
 }
 table(0,.8,3.3,1.16);
 physicalBox(-.85,1.13,1.02,.42,.42,.42,mat(0xc85442),{mass:1.25,name:'Red cube'});
 ball(.03,1.15,1.02,.235,0x34638a,'Blue rubber ball');
 physicalBox(.83,1.12,1.06,.55,.40,.32,mat(0x426e42),{mass:2.4,name:'Weighted block'});
 physicalBox(0,1.02,.46,.36,.19,.30,mat(0xe3dbc0),{mass:.38,name:'Small block'});
 table(-7,-4,3,1.4);table(7,-4,3,1.4);
 for(let i=0;i<3;i++)physicalBox(-7+i*.54-.54,1.24,-4,.48,.48,.48,mat([0x8e5a39,0x79524e,0xa06836][i]),{mass:1.2+i*1.1,name:'Stacking crate'});
 for(let i=0;i<3;i++)ball(7+(i-1)*.6,1.2,-4,.22, [0x3a7870,0xcb7a36,0x6a4b87][i],'Rubber ball');
 for(let i=0;i<5;i++)physicalBox(4+(i%2)*.68,.27+Math.floor(i/2)*.54,-8,.54,.54,.54,mat(0xa87644),{mass:1.7,name:'Wooden cube'});
 physicalBox(-4,.26,-5,.52,.52,.52,mat(0x8b503b),{mass:3.2,name:'Heavy cube'});
 for(let i=0;i<3;i++)ball(-3.3+i*.58,.23,5,.22,0x5e8e98,'Floor ball');
 // A low step platform for basic player collision experiments.
 for(let i=0;i<3;i++)physicalBox(-9,.15*(i+1),5-i*.85,2.5,.3*(i+1),.85,tableMat,{walkBlock:true});
 const player={pos:V(2.85,0,3.35),vy:0,grounded:true,vel:V(),yaw:0,pitch:-.12};
 let circleDrag=createCircleDrag(),circleSeen=-Infinity,lastCalibrationStatus='';
 const walk=createLegWalk(),bodyMotion=createBodyMotion();let eyeHeight=1.65,jumpRequested=false;
 const avatarQ=new THREE.Quaternion(),avatarOrigin=V(2.85,1.65,3.35);let fullView=false,avatarPose=null;const leanOffset=V();
 const handMat=[mat(0x465b62,.54),mat(0x515b45,.54)], fingerMat=[mat(0x93a9ac,.53),mat(0xafb68d,.53)],armMat=mat(0x30382e,.8);
 const chains=[[0,1,2,3,4],[0,5,6,7,8],[0,9,10,11,12],[0,13,14,15,16],[0,17,18,19,20]];
 const segments=chains.flatMap(ch=>ch.slice(1).map((v,i)=>[ch[i],v]));
 const sphereGeo=new THREE.SphereGeometry(1,12,10),cylGeo=new THREE.CylinderGeometry(1,1,1,10);
 const UP=V(0,1,0);
 function tube(mesh,a,b,r){let delta=b.clone().sub(a);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.scale.set(r,Math.max(.001,delta.length()),r);mesh.quaternion.setFromUnitVectors(UP,delta.normalize());}
 function newHand(side,i){
  const group=new THREE.Group();scene.add(group);
  const palm=new THREE.Mesh(sphereGeo,handMat[i]);palm.scale.set(.092,.12,.052);group.add(palm);
  const dots=Array.from({length:21},(_,j)=>{const m=new THREE.Mesh(sphereGeo,fingerMat[i]);m.scale.setScalar(j===0?.032:.022);group.add(m);return m;});
  const bones=segments.map(()=>{const m=new THREE.Mesh(cylGeo,handMat[i]);group.add(m);return m;});
  const upperArm=new THREE.Mesh(cylGeo,armMat),forearm=new THREE.Mesh(cylGeo,armMat);
  const joints=[.085,.057].map(radius=>{const joint=new THREE.Mesh(sphereGeo,fingerMat[i]);joint.scale.setScalar(radius);group.add(joint);return joint;});
  const cuffs=Array.from({length:2},()=>{const cuff=new THREE.Mesh(cylGeo,handMat[i]);group.add(cuff);return cuff;});
  group.add(upperArm,forearm);
  return {side,i,group,palm,dots,bones,upperArm,forearm,joints,cuffs,local:V(side*.48,-.47,-1.05),target:V(side*.48,-.47,-1.05),world:V(),lastWorld:V(),lastLocal:V(),vel:V(),seen:-Infinity,observed:false,closed:false,lastClosed:false,held:null,raw:null,rawWorld:null,posePoints:null,shape:createHandPose(),depth:createWristDepth(),neutral:null,steerPoint:null,elbowLocal:null,shoulderLocal:null,depthFactor:1,reference:0,lastSize:0,previousPoint:null,imageVelocity:{x:0,y:0},previousMeasured:null,sampleTime:-Infinity,measureVel:V(),openSeen:-Infinity,gripState:{value:false,candidate:false,since:0,samples:0},stroke:0,palmQ:new THREE.Quaternion(),valid:false,init:false,motion:[],ambiguous:false};
 }
 const hands=[newHand(-1,0),newHand(1,1)];
 // Full-body view uses the same captured joints, hands and physics objects.
 const bodyGroup=new THREE.Group();scene.add(bodyGroup);bodyGroup.visible=false;
 const bodyMat=mat(0x49565a),jointMat=mat(0x8fabae);
 const bodyPairs=[[11,12],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,29],[29,31],[28,30],[30,32]];
 const bodyBones=bodyPairs.map(()=>{const m=new THREE.Mesh(cylGeo,bodyMat);bodyGroup.add(m);return m;});
 const bodyDots=[0,11,12,23,24,25,26,27,28,29,30,31,32].map(i=>{const m=new THREE.Mesh(sphereGeo,jointMat);m.scale.setScalar(i===0?.17:.073);bodyGroup.add(m);return [i,m];});
 function drawFullBody(now){
  bodyGroup.visible=fullView;
  if(!fullView)return;
  const pts=avatarPose&&now-body.time<650?avatarPose:null;
  const rest={0:V(0,-.04,0),11:V(-.22,-.40,0),12:V(.22,-.40,0),23:V(-.20,-.85,0),24:V(.20,-.85,0),25:V(-.20,-1.24,0),26:V(.20,-1.24,0),27:V(-.20,-1.60,0),28:V(.20,-1.60,0),29:V(-.20,-1.60,.04),30:V(.20,-1.60,.04),31:V(-.20,-1.60,-.13),32:V(.20,-1.60,-.13)};
  const point=i=>{const p=pts?pts[i]:rest[i];return p?V(p.x,p.y,p.z).applyQuaternion(avatarQ).add(avatarOrigin):null;};
  bodyPairs.forEach(([a,b],i)=>{const p=point(a),q=point(b),m=bodyBones[i];m.visible=!!(p&&q);if(m.visible)tube(m,p,q,i<4?.11:.075);});
  bodyDots.forEach(([i,m])=>{const p=point(i);m.visible=!!p;if(p)m.position.copy(p);});
 }
 const video=$('video'),canvas=$('landmarks'),ctx=canvas.getContext('2d');
 const keys=new Set();let started=false,activeCamera=false,startingCamera=false,stream=null,handsModel=null,trackingToken=0,mode='keyboard';
 let handIdentity=createHandIdentity(),rangeState=createRangeState(),lastRange=FULL_FRAME,legacyCaptureRegion=FULL_FRAME,wideZoom=false;
 let handWorker=null,workerBusy=false,workerStarted=0,workerSequence=0,slowWorkerFrames=0,trackerName='AI',legacyLoading=false,legacyCaptureTime=0,trackingLatency=0,clapState=createClapState(),clapUntil=0;
 let body=createBodyState(),poseWorker=null,poseModel=null,poseBusy=false,poseStarted=0,poseLastSubmit=-Infinity,poseLatency=0,poseMode='off',poseLoadTimer=null,poseGeneration=0;
 let drag=null,manualGrip=false,frameCount=0,trackingHz=0,lastHandPacket=-Infinity,lastLabel=0;
 const status=t=>{$('status').textContent=t;};const prompt=t=>{$('prompt').textContent=t;};
 let pairLink=null,remote=false,remoteWidth=0,remoteHeight=0,remoteLast=-Infinity,remotePaused=true,remoteSeq={};
 const captureWidth=()=>remote?remoteWidth:video.videoWidth;
 const captureHeight=()=>remote?remoteHeight:video.videoHeight;
 const captureAspect=()=>captureWidth()/(captureHeight()||1)||4/3;
 const overlayOpen=()=>!$('intro').hidden||!$('help').hidden||!$('pairPanel').hidden;
 function release(h,throwIt=true){
  if(!h.held)return;const ob=h.held;h.held=null;ob.holder=null;ob.body.type=C.Body.DYNAMIC;ob.body.mass=ob.mass;ob.body.updateMassProperties();ob.body.collisionResponse=true;
  const v=throwIt?(activeCamera?V().copy(throwVelocity(h.motion,performance.now())).applyQuaternion(avatarQ):h.vel.clone().clampLength(0,7)):V();h.motion.length=0;ob.body.velocity.set(v.x,v.y,v.z);ob.body.angularVelocity.set(0,0,0);ob.body.aabbNeedsUpdate=true;ob.body.wakeUp();
 }
 function grab(h,ob){
  if(!ob||ob.holder)return;h.motion.length=0;h.held=ob;ob.holder=h;ob.body.type=C.Body.KINEMATIC;ob.body.velocity.set(0,0,0);ob.body.angularVelocity.set(0,0,0);ob.body.collisionResponse=false;ob.body.wakeUp();
  const q=new THREE.Quaternion(ob.body.quaternion.x,ob.body.quaternion.y,ob.body.quaternion.z,ob.body.quaternion.w);
  ob.grabQ=h.palmQ.clone().invert().multiply(q);
 }
 function nearest(h){
  let best=null,dist=.44;for(const o of objects){if(o.holder)continue;const p=o.mesh.position,dx=Math.max(Math.abs(p.x-h.world.x)-o.radius,0),dy=Math.max(Math.abs(p.y-h.world.y)-o.radius,0),dz=Math.max(Math.abs(p.z-h.world.z)-o.radius,0),d=Math.hypot(dx,dy,dz);if(d<dist){dist=d;best=o;}}
  return best;
 }
 function rayObject(){const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(0,0),camera);let hit=ray.intersectObjects(objects.filter(o=>!o.holder).map(o=>o.mesh),false)[0];return hit&&hit.distance<3.1?objects.find(o=>o.mesh===hit.object):null;}
 function clearGrip(h){
  h.closed=false;h.lastClosed=false;h.gripState={value:false,candidate:false,since:0,samples:0};
 }
 function resetWalking(){resetLegWalk(walk);resetBodyMotion(bodyMotion);jumpRequested=false;}
 function calibrate(){
  if(!activeCamera)return;
  const now=performance.now(),bodyCount=calibrateBody(body,now);let count=0;
  for(const h of hands){
   if(h.raw&&now-h.seen<420&&h.lastSize>.003){h.reference=h.lastSize;h.depth=createWristDepth();h.neutral=h.steerPoint?{...h.steerPoint}:null;h.stroke=0;h.measureVel.set(0,0,0);count++;}
  }
  cancelCircleDrag(circleDrag);circleSeen=-Infinity;resetWalking();
  if(!bodyCount&&!count){prompt('Keep your hips and knees visible and feet still to calibrate walking.');return;}
  prompt('Arms calibrated. Keep feet still briefly to recalibrate walking.');
 }
 function dist2(a,b){return Math.hypot((a.x-b.x)*(captureAspect()),a.y-b.y);}
 function grip(l,was){
  const s=Math.max(.003,palmSize(l,captureAspect()));let folded=0;
  for(const [base,mid,tip] of [[5,6,8],[9,10,12],[13,14,16],[17,18,20]]){
   if(dist2(l[tip],l[0])<dist2(l[mid],l[0])*(was?1.09:.93)||dist2(l[tip],l[base])<s*(was?.85:.67))folded++;
  }
  return folded>=3; // Circle/pinch is reserved for view dragging; fist grabs.
 }
 function clapFeedback(event,now){
  if(!event.clapped)return;
  // A clap is feedback only. Never snap the avatar hands, clear grips, or
  // cancel a walking stroke because the clap classifier fired.
  clapUntil=now+190;
  const badge=$('clapCount');badge.textContent='Claps: '+event.count+' · detected';
  badge.classList.add('clap-active');
  prompt('Clap detected!');
 }
 function updateHands(res){
  if(!activeCamera)return;
  const now=performance.now(),capture=Number.isFinite(res.timestamp)?res.timestamp:now,aspect=captureAspect();
  lastRange=res.region||FULL_FRAME;
  // Convert region-local image landmarks before identity assignment, body
  // fusion, grip detection, gestures, and preview. World landmarks stay metric.
  res={...res,multiHandLandmarks:mapFrameLandmarks(res.multiHandLandmarks,lastRange)};
  trackingLatency=damp(trackingLatency,Number.isFinite(res.latency)?res.latency:Math.max(0,now-capture),.05,10);
  const previous=hands.map(h=>({point:h.previousPoint,time:h.seen,velocity:h.imageVelocity,held:!!h.held}));
  const lookPair=[null,null],walkFrame=body.frame&&Math.abs(capture-body.frame.time)<250?body.frame:null;
  // Always update temporal identity, even when pose anchors supply the slots.
  const identitySlots=assignHands(res.multiHandLandmarks,res.multiHandedness,previous,now,handIdentity);
  const assigned=poseHandSlots(res.multiHandLandmarks,body,capture,aspect)||identitySlots;
  const anchors=[15,16].map(i=>getJoint(body,i,capture,250));
  const overlapping=handsOverlap(res.multiHandLandmarks,aspect,anchors);
  const slots=overlapping?[null,null]:assigned;
  for(const h of hands)h.ambiguous=overlapping;
  if(Number.isFinite(lastHandPacket)){const hz=1000/Math.max(1,now-lastHandPacket);trackingHz=trackingHz?trackingHz*.8+hz*.2:hz;}
  lastHandPacket=now;const palms=[null,null];
  for(let i=0;i<2;i++){
   const h=hands[i],lms=slots[i];h.observed=!!lms;if(!lms){if(overlapping)h.motion.length=0;continue;}
   const age=now-h.seen,first=!h.raw||age>700,dt=clamp((capture-h.sampleTime)/1000,.012,.20);
   const wrist=lms[0],apparent=palmSize(lms,aspect);
   if(!Number.isFinite(apparent)||apparent<.003)continue;
   const sourceIndex=(res.multiHandLandmarks||[]).indexOf(lms);
   const world=res.multiHandWorldLandmarks?.[sourceIndex];
   const metrics=worldPalmMetrics(world);
   if(metrics)h.depthFactor=first?metrics.projection:damp(h.depthFactor,metrics.projection,dt,19);
   const size=apparent/Math.max(.58,h.depthFactor);
   if(metrics){
    if(first||!h.rawWorld)h.rawWorld=world.map(v=>({...v}));
    else {const f=1-Math.exp(-dt*42);h.rawWorld=h.rawWorld.map((v,j)=>({x:v.x+(world[j].x-v.x)*f,y:v.y+(world[j].y-v.y)*f,z:v.z+(world[j].z-v.z)*f}));}
   }else h.rawWorld=null;
   if(first){h.raw=lms.map(p=>({...p}));h.stroke=0;h.measureVel.set(0,0,0);h.previousMeasured=null;clearGrip(h);}
   else{
    const f=1-Math.exp(-dt*46);
    h.raw=h.raw.map((p,j)=>({x:p.x+(lms[j].x-p.x)*f,y:p.y+(lms[j].y-p.y)*f,z:p.z+(lms[j].z-p.z)*f}));
   }
   h.lastSize=first?size:damp(h.lastSize||size,size,dt,24);
   if(!h.reference)h.reference=h.lastSize;
   // Correct small palm-size drift only during a steady, free-hand pose.
   // Larger deliberate reaches must not be absorbed into calibration.
   else if(!first&&!h.held&&!h.closed&&h.measureVel.length()<.18&&Math.abs(h.lastSize/h.reference-1)<.085&&Math.hypot(h.imageVelocity.x,h.imageVelocity.y)<.12)h.reference=damp(h.reference,h.lastSize,dt,.30);
   const ratio=clamp(h.lastSize/Math.max(.003,h.reference),.60,2.15),sense=Number($('sensitivity').value);
   const arm=bodyArm(body,i,capture,sense);
   const mapped=arm&&arm.fresh?mapBodyPoint(body.frame,wrist,body.world[i===0?15:16],sense):null;
   const fallbackZ=clamp(-1.12-(ratio-1)*1.55*sense,-2.70,-.53);
   const z=wristDepth(h.depth,h.lastSize,walkFrame?.span,mapped?.z,fallbackZ,capture,sense,!h.held&&h.measureVel.length()<.18);
   const measured=mapped?{x:mapped.x,y:mapped.y,z}:{x:clamp((.5-wrist.x)*4.5*sense,-2.25,2.25),y:clamp((.5-wrist.y)*3.65*sense-.34,-1.57,1.30),z};
   h.steerPoint={x:(.5-wrist.x)*3.5,y:(.5-wrist.y)*3.0};
   if(!h.neutral)h.neutral={...h.steerPoint};
   const before={x:h.target.x,y:h.target.y,z:h.target.z};
   const target=first?measured:adaptivePoint(before,measured,dt);
   h.target.set(target.x,target.y,target.z);
   if(h.previousMeasured&&age<250){
    const v=V(measured.x-h.previousMeasured.x,measured.y-h.previousMeasured.y,measured.z-h.previousMeasured.z).multiplyScalar(1/dt).clampLength(0,5.5);
    if(v.length()<.13)v.set(0,0,0);
    h.measureVel.lerp(v,1-Math.exp(-dt*36));
   }else h.measureVel.set(0,0,0);
   const circle=!h.held&&$('dragLook').checked&&circlePose(lms,aspect,circleDrag.owner===i||circleDrag.candidate===i,world);
   // Retarget directly from the latest raw observation, not a second round of
   // smoothed landmarks; preserve the camera silhouette and metric depth.
   updateHandPose(h.shape,lms,world,aspect,capture,circle);
   const spanForDrag=walkFrame?Math.max(.12,walkFrame.span):.40;
   lookPair[i]={x:(wrist.x-(walkFrame?.center.x??.5))*aspect/spanForDrag,y:(wrist.y-(walkFrame?.center.y??.5))/spanForDrag,space:walkFrame?'torso':'camera',circle,held:!!h.held};
   h.closed=stableGrip(h.gripState,!circle&&(metricGrip(world,h.closed)??grip(lms,h.closed)),now);
   if(!h.closed)h.openSeen=now;
   const motion=!first&&age<300&&!h.closed&&!h.held&&h.previousMeasured?strokeSpeed(h.previousMeasured,measured,dt):0;
   h.stroke=damp(h.stroke,motion,dt,motion>h.stroke?22:14);
   palms[i]=clapPalm(lms,aspect,!h.closed&&!h.held&&!circle,z);
   h.previousMeasured=measured;
   if(h.previousPoint&&age<250){
    h.imageVelocity.x=damp(h.imageVelocity.x,clamp((wrist.x-h.previousPoint.x)/dt,-3,3),dt,24);
    h.imageVelocity.y=damp(h.imageVelocity.y,clamp((wrist.y-h.previousPoint.y)/dt,-3,3),dt,24);
   }else h.imageVelocity={x:0,y:0};
   h.previousPoint={x:wrist.x,y:wrist.y};h.sampleTime=capture;h.seen=now;
  }
  const circles=lookPair.filter(p=>p?.circle).length;
  // Hands only control hand interactions, claps and looking. No hand
  // packet can create or reset a leg movement event.
  if(!overlayOpen()&&$('dragLook').checked){
   if(circles===1)circleSeen=now;
   updateCircleDrag(circleDrag,lookPair,capture,now,Number($('lookSensitivity').value));
  }else{cancelCircleDrag(circleDrag);circleSeen=-Infinity;}
  const looking=circles===1||circleDrag.owner!==null||now-circleSeen<170;
  if(!overlayOpen()&&!looking&&!hands.some(h=>h.held)&&$('clapEnabled').checked)clapFeedback(updateClap(clapState,palms[0],palms[1],now,aspect),now);
  else{clapState.armed=false;clapState.lastPair=null;clapState.anchor=null;}
  drawLandmarks(slots);
  if(++frameCount===1){status(trackerName+' tracking active');prompt('Make a thumb-index circle and drag to turn. Leg tracking controls walking.');}
  if(now-lastLabel>200){
   refreshTrackingLabel(now);
   lastLabel=now;
  }
 }
 function refreshTrackingLabel(now){
  const count=hands.filter(h=>h.observed&&now-h.seen<400).length, joints=body.observed.filter((good,i)=>good&&now-body.seen[i]<420).length;
  const calibration=body.frame&&now-body.frame.time<450||count>0?'ready':'waiting';
  const calibrationText=remote&&remotePaused?'Waiting for phone motion':calibration==='ready'?'Auto calibrated · motion ready':'Show hands / shoulders';
  const label=$('calibrationStatus');if(label.textContent!==calibrationText)label.textContent=calibrationText;
  label.dataset.state=calibration;lastCalibrationStatus=calibration;
  const look=$('headLook').checked&&now-bodyMotion.headSeen<330?'Head steering · '+(Math.abs(bodyMotion.headRate[0])>.07?(bodyMotion.headRate[0]>0?'left':'right'):'neutral'):$('headLook').checked?'Head out of frame · hand look fallback':!$('dragLook').checked?'Manual view':circleDrag.owner!==null&&now-circleDrag.received<300?(circleDrag.owner===0?'Left':'Right')+' circle · DRAGGING':circleDrag.candidate!==null?'Circle detected…':'Circle thumb + index to look';
  $('walkStatus').textContent=!$('gestureMove').checked?'Walk: off':'Walk: '+legWalkLabel(walk,now)+' · legs '+(now-walk.lastStamp<420?walk.visible:0)+'/4';
  $('rangeStatus').textContent=(captureWidth()?captureWidth()+'×'+captureHeight():'Camera')+(remote?' · iPhone data only':(wideZoom?' · widest zoom':' · native view')+(isFullFrame(lastRange)?' · full-frame search':' · distance assist'));
  $('trackingLabel').textContent='Body '+joints+'/33 · Hands '+count+'/2 · '+Math.round(trackingHz)+' Hz · '+Math.round(trackingLatency)+' ms';
  $('bodyStatus').textContent=(poseMode==='loading'?'Body AI loading…':poseMode==='off'?'Body AI unavailable · hand fallback':joints?'Body tracking · '+Math.round(poseLatency)+' ms': 'Show shoulders / arms')+' · '+look;
 }
 function updatePose(landmarks,world,stamp,latency){
  if(!activeCamera)return;
  updateBody(body,landmarks,world,stamp,captureAspect());
  avatarPose=fullBodyPoints(body.points.map((p,i)=>body.observed[i]?p:null),body.world,captureAspect());
  poseLatency=poseLatency?poseLatency*.82+latency*.18:latency;
  const now=performance.now(),aspect=captureAspect();
  if(!overlayOpen())updateBodyMotion(bodyMotion,landmarks,stamp,now,aspect);
  // Only fresh raw lower-body pose observations drive locomotion.
  if(!overlayOpen()&&$('gestureMove').checked)updateLegWalk(walk,landmarks,stamp,now,aspect);
  else if(walk.valid)resetLegWalk(walk);
  drawLandmarks(hands.map(h=>h.observed&&performance.now()-h.seen<420?h.raw:null));
  refreshTrackingLabel(performance.now());
 }
 function drawLandmarks(slots){
  if(captureWidth()&&(canvas.width!==captureWidth()||canvas.height!==captureHeight())){canvas.width=captureWidth();canvas.height=captureHeight();}
  ctx.clearRect(0,0,canvas.width,canvas.height);ctx.lineWidth=2.5;
  const now=performance.now();ctx.strokeStyle='#7ff5b8';ctx.fillStyle='#d4ffdd';
  for(const [a,b] of BODY_CONNECTIONS){const p=getJoint(body,a,now,400),q=getJoint(body,b,now,400);if(!p||!q||!body.observed[a]||!body.observed[b])continue;ctx.beginPath();ctx.moveTo(p.x*canvas.width,p.y*canvas.height);ctx.lineTo(q.x*canvas.width,q.y*canvas.height);ctx.stroke();}
  for(let i=0;i<33;i++){const p=getJoint(body,i,now,400);if(!p||!body.observed[i])continue;ctx.beginPath();ctx.arc(p.x*canvas.width,p.y*canvas.height,3.4,0,Math.PI*2);ctx.fill();}

  for(let i=0;i<slots.length;i++){
   const lms=slots[i];if(!lms)continue;ctx.strokeStyle=i===0?'#f7db6e':'#8ae4eb';
   for(const [a,b] of segments){ctx.beginPath();ctx.moveTo(lms[a].x*canvas.width,lms[a].y*canvas.height);ctx.lineTo(lms[b].x*canvas.width,lms[b].y*canvas.height);ctx.stroke();}
   ctx.fillStyle='#eafff5';for(const p of lms){ctx.beginPath();ctx.arc(p.x*canvas.width,p.y*canvas.height,2.8,0,Math.PI*2);ctx.fill();}
  }
 }
 const HANDS_URL=CDN+'@mediapipe/hands@0.4.4675469240/';
 function loadLibrary(url,name,timeout=22000){
  if(window[name])return Promise.resolve();
  return new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src=url;
   const timer=setTimeout(()=>{script.remove();reject(new Error(name+' download timed out'));},timeout);
   script.onload=()=>{clearTimeout(timer);window[name]?resolve():reject(new Error(name+' unavailable'));};
   script.onerror=()=>{clearTimeout(timer);script.remove();reject(new Error(name+' could not download'));};document.head.append(script);
  });
 }
 function withTimeout(promise,ms,message){
  let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})]).finally(()=>clearTimeout(timer));
 }
 function cameraQuality(on){
  camera.fov=activeCamera?90:71;camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,on?1:1.65));
  renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.autoUpdate=!on;renderer.shadowMap.needsUpdate=true;
 }
 const POSE_MODEL='https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
 const VISION_URL=CDN+'@mediapipe/tasks-vision@0.10.14/';
 function closePose(){
  ++poseGeneration;clearTimeout(poseLoadTimer);poseLoadTimer=null;
  if(poseWorker){poseWorker.terminate();poseWorker=null;}
  if(poseModel){try{poseModel.close();}catch{}poseModel=null;}
  poseBusy=false;poseMode='off';poseLastSubmit=-Infinity;poseStarted=0;poseLatency=0;body=createBodyState();
 }
 async function poseFallback(generation,reason){
  if(!activeCamera||generation!==poseGeneration)return;
  console.warn('Body worker unavailable, trying main-thread body AI:',reason);
  clearTimeout(poseLoadTimer);if(poseWorker){poseWorker.terminate();poseWorker=null;}poseBusy=false;poseMode='loading';
  try{
   const {FilesetResolver,PoseLandmarker}=await import(VISION_URL+'vision_bundle.mjs');
   const files=await FilesetResolver.forVisionTasks(VISION_URL+'wasm');
   let instance;
   for(const delegate of ['GPU','CPU']){
    if(!activeCamera||generation!==poseGeneration)return;
    try{
     instance=await PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:POSE_MODEL,delegate},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.45,minPosePresenceConfidence:.43,minTrackingConfidence:.45,outputSegmentationMasks:false});
     break;
    }catch(err){console.warn('Body delegate '+delegate+' failed',err);}
   }
   if(!instance)throw Error('Body model unavailable');
   if(!activeCamera||generation!==poseGeneration){instance.close();return;}
   poseModel=instance;poseMode='compatibility';
  }catch(err){if(activeCamera&&generation===poseGeneration){poseMode='off';refreshTrackingLabel(performance.now());console.warn('Body model unavailable',err);}}
 }
 function startPose(){
  const generation=++poseGeneration;poseMode='loading';
  if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap){void poseFallback(generation,'Worker unsupported');return;}
  try{
   const worker=new Worker(new URL('./pose-worker.js?v=0.5.8',import.meta.url));poseWorker=worker;
   const fail=reason=>{if(poseWorker===worker&&generation===poseGeneration)void poseFallback(generation,reason);};
   poseLoadTimer=setTimeout(()=>fail('Initialization timed out'),65000);
   worker.onmessage=({data:m})=>{
    if(!activeCamera||poseWorker!==worker||generation!==poseGeneration)return;
    if(m.type==='ready'){clearTimeout(poseLoadTimer);poseMode='worker';poseBusy=false;poseLatency=m.benchmarkMs||0;refreshTrackingLabel(performance.now());}
    else if(m.type==='result'){poseBusy=false;updatePose(m.landmarks,m.world,m.timestamp,m.latency);}
    else if(m.type==='error')fail(m.message);
   };
   worker.onerror=e=>fail(e.message);worker.postMessage({type:'init'});
  }catch(e){void poseFallback(generation,e.message);}
 }
 function scanPose(now,legacyHandBusy=false){
  if(!activeCamera)return;
  // Body tracking and finger tracking have independent latest-frame queues, never backlogs.
  if(poseMode==='worker'&&poseWorker){
   if(poseBusy&&now-poseStarted>3500){void poseFallback(poseGeneration,'Body inference timed out');return;}
   const armed=walk.ready;
   const interval=armed?(trackingLatency>150?75:poseLatency>80?48:28):(trackingLatency>140?110:poseLatency>80?72:42);
   if(poseBusy||now-poseLastSubmit<interval)return;
   const worker=poseWorker,generation=poseGeneration;poseBusy=true;poseStarted=poseLastSubmit=now;
   const w=Math.min(video.videoWidth||480,poseLatency>140?480:poseLatency>75||armed?640:768),h=Math.round((video.videoHeight||360)*w/(video.videoWidth||480));
   createImageBitmap(video,{resizeWidth:w,resizeHeight:h,resizeQuality:'low'}).catch(()=>createImageBitmap(video)).then(bitmap=>{
    if(!activeCamera||generation!==poseGeneration||worker!==poseWorker){bitmap.close();return;}
    worker.postMessage({type:'frame',timestamp:now,bitmap},[bitmap]);
   }).catch(e=>{if(worker===poseWorker)void poseFallback(generation,e.message);});
  }else if(poseMode==='compatibility'&&poseModel&&!legacyHandBusy&&!poseBusy&&now-poseLastSubmit>Math.max(95,poseLatency*2)){
   poseBusy=true;poseLastSubmit=now;
   try{const start=performance.now(),r=poseModel.detectForVideo(video,now);updatePose(r.landmarks?.[0]||[],r.worldLandmarks?.[0]||[],now,performance.now()-start);}
   catch(err){console.warn('Body compatibility inference stopped',err);try{poseModel.close();}catch{}poseModel=null;poseMode='off';}
   finally{poseBusy=false;}
  }
 }
 function closeHandWorker(){
  if(handWorker){handWorker.terminate();handWorker=null;}
  workerBusy=false;workerSequence=0;slowWorkerFrames=0;
 }
 async function startLegacy(){
  trackerName='Compatibility AI';
  await loadLibrary(HANDS_URL+'hands.js','Hands');
  handsModel=new window.Hands({locateFile:file=>HANDS_URL+file});
  handsModel.setOptions({selfieMode:false,maxNumHands:2,modelComplexity:0,minDetectionConfidence:.38,minTrackingConfidence:.40});
  handsModel.onResults(res=>updateHands({...res,timestamp:legacyCaptureTime,region:legacyCaptureRegion,latency:performance.now()-legacyCaptureTime}));
  await withTimeout(handsModel.initialize(),35000,'Compatibility tracker initialization timed out.');
 }
 async function startFastWorker(){
  if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap)throw new Error('Background model is not supported.');
  const worker=new Worker(new URL('./hand-worker.js?v=0.5.8',import.meta.url));handWorker=worker;
  await withTimeout(new Promise((resolve,reject)=>{
   worker.onmessage=event=>{
    const m=event.data;
    if(m.type==='ready'){if(m.benchmarkMs>200){reject(new Error('Background '+m.delegate+' too slow at '+m.benchmarkMs+' ms.'));return;}trackerName='AI worker '+m.delegate;resolve();}
    else if(m.type==='error')reject(new Error(m.message||'Worker initialization failed'));
   };
   worker.onerror=error=>reject(new Error(error.message||'Unable to start worker'));
   worker.postMessage({type:'init'});
  }),48000,'Background AI initialization timed out.');
  worker.onmessage=event=>{
   if(!activeCamera||handWorker!==worker)return;
   const m=event.data;
   if(m.type==='result'){workerBusy=false;updateHands(m);slowWorkerFrames=m.latency>250?slowWorkerFrames+1:Math.max(0,slowWorkerFrames-1);if(slowWorkerFrames>=6)switchToLegacy('Repeated slow inference.');}
   else if(m.type==='error')switchToLegacy(m.message);
  };
  worker.onerror=error=>{if(activeCamera&&handWorker===worker)switchToLegacy(error.message);};
 }
 async function switchToLegacy(reason){
  if(legacyLoading||!activeCamera)return;
  console.warn('Background AI unavailable, using compatibility tracker:',reason);handIdentity=createHandIdentity();closeHandWorker();legacyLoading=true;const token=trackingToken;
  status('Switching to compatibility AI…');
  try{
   await startLegacy();
   if(activeCamera&&token===trackingToken){status(trackerName+' tracking active');prompt('Compatibility tracking ready.');}
   else if(handsModel){const model=handsModel;handsModel=null;Promise.resolve(model.close()).catch(()=>{});}
  }catch(error){if(activeCamera&&token===trackingToken){console.error(error);if(handsModel){const old=handsModel;handsModel=null;Promise.resolve(old.close()).catch(()=>{});}trackerName='Body AI';status('Finger AI unavailable · body tracking continues');}}
  finally{legacyLoading=false;}
 }
 function scheduleScan(scan){
  if(typeof video.requestVideoFrameCallback==='function')video.requestVideoFrameCallback(scan);
  else requestAnimationFrame(scan);
 }
 async function enableCamera(){
  if(activeCamera||startingCamera)return;if(pairLink)cancelPair();startingCamera=true;$('pairBtn').disabled=$('startPair').disabled=true;$('cameraBtn').disabled=true;$('startCamera').disabled=true;status('Requesting camera…');$('loadingError').textContent='';
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera requires HTTPS or localhost.');
   const constraints={facingMode:{ideal:'user'},width:{ideal:1280},height:{ideal:960},aspectRatio:{ideal:4/3},frameRate:{ideal:45,max:60}};
   if(navigator.mediaDevices.getSupportedConstraints?.().resizeMode)constraints.resizeMode={ideal:'none'};
   stream=await navigator.mediaDevices.getUserMedia({video:constraints,audio:false});
   // Optical/digital zoom is hardware dependent. Request the widest exposed
   // setting when supported, never pretend to expand beyond the camera sensor.
   wideZoom=false;const track=stream.getVideoTracks()[0];
   try{const zoom=track.getCapabilities?.().zoom;if(zoom&&Number.isFinite(zoom.min)){await track.applyConstraints({advanced:[{zoom:zoom.min}]});const actual=track.getSettings?.().zoom;wideZoom=Number.isFinite(actual)&&Math.abs(actual-zoom.min)<.02;}}catch(err){console.info('Camera zoom not exposed:',err);}
   video.srcObject=stream;await video.play();
   $('cameraFrame').style.aspectRatio=video.videoWidth&&video.videoHeight?video.videoWidth+' / '+video.videoHeight:'4 / 3';
   $('tracking').hidden=false;$('tracking').classList.add('compact');$('previewSize').textContent='Larger';$('previewSize').setAttribute('aria-pressed','true');
   $('calibrationStatus').textContent='Waiting for hands';$('calibrationStatus').dataset.state='waiting';status('Loading and warming up fast background AI…');
   try{await startFastWorker();}
   catch(err){console.warn('Background worker fallback:',err);closeHandWorker();status('Loading compatibility AI…');try{await startLegacy();}catch(e){console.warn('Finger tracking unavailable; body tracking will still start',e);if(handsModel){try{await handsModel.close();}catch{}handsModel=null;}trackerName='Body AI';}}
   activeCamera=true;mode='camera';closePose();cancelCircleDrag(circleDrag);circleSeen=-Infinity;lastCalibrationStatus='';startPose();resetWalking();walk.count=0;rangeState=createRangeState();lastRange=legacyCaptureRegion=FULL_FRAME;frameCount=0;trackingHz=trackingLatency=0;lastHandPacket=-Infinity;lastLabel=0;manualGrip=false;clapState=createClapState();clapUntil=0;handIdentity=createHandIdentity();
   for(const h of hands){release(h,false);h.seen=-Infinity;h.observed=false;h.reference=0;h.lastSize=0;h.raw=null;h.rawWorld=null;h.posePoints=null;h.shape=createHandPose();h.depth=createWristDepth();h.neutral=null;h.steerPoint=null;h.elbowLocal=null;h.shoulderLocal=null;h.armUpper=h.armLower=null;h.depthFactor=1;h.previousPoint=null;h.imageVelocity={x:0,y:0};h.previousMeasured=null;h.sampleTime=-Infinity;h.measureVel.set(0,0,0);h.openSeen=-Infinity;h.init=false;h.stroke=0;clearGrip(h);}
   cameraQuality(true);$('walkStatus').hidden=false;$('clapCount').hidden=!$('clapEnabled').checked;$('clapCount').textContent='Claps: 0';
   $('cameraBtn').textContent='Stop camera';$('calibrateBtn').disabled=false;$('intro').hidden=true;started=true;status('Motion AI · finding body & hands');prompt('Keep your hands and shoulders visible. Circle thumb and index to drag the view.');
   const token=++trackingToken;let lastVideoTime=-1;
   const legacyCanvas=document.createElement('canvas'),legacyCtx=legacyCanvas.getContext('2d');
   function captureRegion(){
    const now=performance.now(),aspect=captureAspect();
    const anchors=[13,14,15,16].map(i=>body.observed[i]?getJoint(body,i,now,350):null);
    // Detailed hand landmarks can also maintain the crop envelope when a
    // pose wrist is briefly occluded.
    for(const h of hands)if(h.observed&&now-h.seen<250&&h.previousPoint)anchors.push(h.previousPoint);
    const count=hands.filter(h=>h.observed&&now-h.seen<400).length;
    const region=chooseTrackingRegion(rangeState,body.frame,anchors,now,aspect,count);
    return pixelRegion(region,video.videoWidth,video.videoHeight);
   }
   async function captureBitmap(){
    const r=captureRegion(),width=Math.min(r.sw,rangeState.distant?handInputWidth(trackingLatency):Math.min(768,handInputWidth(trackingLatency))),height=Math.max(1,Math.round(r.sh*width/r.sw));
    try{
     const bitmap=await createImageBitmap(video,r.sx,r.sy,r.sw,r.sh,{resizeWidth:width,resizeHeight:height,resizeQuality:'low'});
     return {bitmap,region:r.region};
    }catch(error){
     // Browser compatibility: fall back to the complete image without a crop.
     return {bitmap:await createImageBitmap(video),region:FULL_FRAME};
    }
   }
   function legacyImage(){
    const r=captureRegion(),w=Math.min(r.sw,rangeState.distant?handInputWidth(trackingLatency):Math.min(768,handInputWidth(trackingLatency))),h=Math.max(1,Math.round(r.sh*w/r.sw));
    legacyCaptureRegion=r.region;
    if(!legacyCtx){legacyCaptureRegion=FULL_FRAME;return video;}
    if(isFullFrame(r.region)&&w===video.videoWidth)return video;
    if(legacyCanvas.width!==w||legacyCanvas.height!==h){legacyCanvas.width=w;legacyCanvas.height=h;}
    legacyCtx.drawImage(video,r.sx,r.sy,r.sw,r.sh,0,0,w,h);return legacyCanvas;
   }
   const scan=async(t)=>{
    if(!activeCamera||token!==trackingToken)return;
    if(video.readyState>=2&&video.currentTime!==lastVideoTime){
     lastVideoTime=video.currentTime;
     const scanTime=performance.now();scanPose(scanTime);
     if(handWorker){
      if(workerBusy&&performance.now()-workerStarted>(workerSequence<4?6500:3000))switchToLegacy('Frame timed out.');
      if(handWorker&&!workerBusy){
       workerBusy=true;workerStarted=performance.now();const worker=handWorker,stamp=workerStarted,sequence=++workerSequence;
       // Never queue frames. If inference is busy, the next available frame is used.
       captureBitmap().then(({bitmap,region})=>{
        if(!activeCamera||token!==trackingToken||worker!==handWorker){bitmap.close();return;}
        try{worker.postMessage({type:'frame',bitmap,region,timestamp:stamp,sequence},[bitmap]);}
        catch(error){bitmap.close();switchToLegacy(error.message);}
       }).catch(error=>{if(worker===handWorker)switchToLegacy(error.message);});
      }
     }else if(handsModel&&!legacyLoading){
      legacyCaptureTime=performance.now();try{await handsModel.send({image:legacyImage()});}
      catch(err){if(token!==trackingToken)return;console.error(err);const old=handsModel;handsModel=null;Promise.resolve(old?.close()).catch(()=>{});trackerName='Body AI';status('Finger AI unavailable · body tracking continues');}
     }
    }
    if(activeCamera&&token===trackingToken)scheduleScan(scan);
   };scheduleScan(scan);
  }catch(err){
   console.error(err);stopCamera();const message=err.name==='NotAllowedError'?'Camera permission denied. Use keyboard mode or allow camera access in your browser.':(err.message||'Unable to start camera.');
   $('loadingError').textContent=message;status('Camera unavailable');prompt(message);
  }finally{startingCamera=false;$('cameraBtn').disabled=false;$('startCamera').disabled=false;$('pairBtn').disabled=$('startPair').disabled=false;}
 }
 function stopCamera(){
  if(pairLink){const old=pairLink;pairLink=null;old.close();}
  remote=false;remotePaused=true;remoteWidth=remoteHeight=0;remoteLast=-Infinity;remoteSeq={};
  $('cameraFrame').classList.remove('remote-preview');$('trackingTitle').textContent='Live motion camera';$('pairBtn').textContent='Connect phone';
  activeCamera=false;trackingToken++;mode='keyboard';closeHandWorker();closePose();
  for(const h of hands){release(h,false);clearGrip(h);h.seen=-Infinity;h.observed=false;h.raw=null;h.rawWorld=null;h.posePoints=null;h.shape=createHandPose();h.depth=createWristDepth();h.neutral=null;h.steerPoint=null;h.elbowLocal=null;h.shoulderLocal=null;h.armUpper=h.armLower=null;h.depthFactor=1;h.previousPoint=null;h.imageVelocity={x:0,y:0};h.previousMeasured=null;h.valid=false;h.reference=0;h.init=false;h.stroke=0;h.measureVel.set(0,0,0);}manualGrip=false;
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}video.srcObject=null;
  if(handsModel){const old=handsModel;handsModel=null;Promise.resolve(old.close()).catch(()=>{});}
  cancelCircleDrag(circleDrag);circleSeen=-Infinity;resetWalking();$('walkStatus').hidden=true;cameraQuality(false);$('clapCount').hidden=true;$('clapCount').classList.remove('clap-active');
  $('tracking').hidden=true;$('cameraBtn').textContent='Enable camera';$('calibrateBtn').disabled=true;cancelCircleDrag(circleDrag);circleSeen=-Infinity;
 }
 function pauseRemote(message){
  if(!remote)return;
  remotePaused=true;remoteLast=-Infinity;
  cancelCircleDrag(circleDrag);circleSeen=-Infinity;resetWalking();body=createBodyState();handIdentity=createHandIdentity();clapState=createClapState();clapUntil=0;
  for(const h of hands){release(h,false);clearGrip(h);h.seen=-Infinity;h.observed=false;h.raw=null;h.rawWorld=null;h.posePoints=null;h.shape=createHandPose();h.depth=createWristDepth();h.reference=0;h.previousPoint=null;h.previousMeasured=null;h.neutral=null;h.steerPoint=null;h.measureVel.set(0,0,0);h.armUpper=h.armLower=null;h.shoulderLocal=h.elbowLocal=null;h.init=false;}
  player.vel.set(0,0,0);drawLandmarks([null,null]);status(message);prompt('Motion paused. Keep the iPhone tracker open.');
 }
 function startRemote(){
  activeCamera=true;remote=true;remotePaused=true;remoteLast=-Infinity;remoteSeq={};mode='camera';started=true;
  trackerName='iPhone AI';poseMode='remote';frameCount=0;trackingHz=trackingLatency=0;lastHandPacket=-Infinity;lastLabel=0;poseLatency=0;lastRange=FULL_FRAME;manualGrip=false;
  $('intro').hidden=true;$('pairPanel').hidden=true;$('tracking').hidden=false;
  $('tracking').classList.add('compact');$('previewSize').textContent='Larger';$('previewSize').setAttribute('aria-pressed','true');$('trackingTitle').textContent='Motion preview';$('cameraFrame').classList.add('remote-preview');$('cameraFrame').style.aspectRatio='4 / 3';
  $('pairBtn').textContent='Disconnect phone';$('cameraBtn').textContent='Stop tracker';$('calibrateBtn').disabled=false;$('walkStatus').hidden=false;
  $('clapCount').hidden=!$('clapEnabled').checked;$('clapCount').textContent='Claps: 0';walk.count=0;cameraQuality(false);
  pauseRemote('iPhone connected · start camera on phone');
  prompt('Tap Start camera tracking on the iPhone.');
 }
 function remoteData(message){
  if(!remote||!activeCamera||message?.v!==PROTOCOL)return;
  if(message.t==='stop'){pauseRemote('Phone camera stopped');return;}
  if(message.t==='camera'){pauseRemote('Phone AI loading…');return;}
  const now=performance.now(),result=decode(message,remoteSeq,now);if(!result)return;
  if(remoteWidth!==result.width||remoteHeight!==result.height){remoteWidth=result.width;remoteHeight=result.height;$('cameraFrame').style.aspectRatio=remoteWidth+' / '+remoteHeight;pauseRemote('Camera framing changed · recalibrating');}
  if(remotePaused){remotePaused=false;frameCount=0;status('iPhone motion connected');prompt('iPhone motion is live.');}
  remoteLast=now;
  if(result.type==='hand')updateHands({...result,region:FULL_FRAME});
  else updatePose(result.landmarks,result.world,result.timestamp,result.latency);
 }
 function cancelPair(){
  if(remote){stopCamera();status('Phone disconnected · keyboard / touch mode');prompt('Reconnect your phone or enable the local camera.');}
  else if(pairLink){const old=pairLink;pairLink=null;old.close();}
  $('pairPanel').hidden=true;
 }
 function openPair(){
  if(startingCamera)return;
  if(remote){cancelPair();return;}
  if(activeCamera)stopCamera();
  if(pairLink)cancelPair();
  keys.clear();$('approvePair').hidden=true;$('pairPanel').hidden=false;$('pairStatus').textContent='Opening connection…';
  let session;
  try{
   session=openLink({host:true,onState:(state,message)=>{
    if(pairLink!==session)return;
    $('pairStatus').textContent=message;$('approvePair').hidden=state!=='approval';
    if(state==='connected'){startRemote();}
    else if(state==='error'){
     if(remote){stopCamera();status(message);prompt('Connect the phone again to resume motion.');}
     else{pairLink=null;$('pairCode').textContent='—';$('copyPair').disabled=true;}
    }
   },onData:remoteData});
   pairLink=session;
   $('pairCode').textContent=session.code;
   const url=new URL('./tracker.html',location.href);url.searchParams.set('code',session.code);
   $('trackerLink').href=url.href;$('copyPair').disabled=false;
   $('copyPair').onclick=async()=>{try{await navigator.clipboard.writeText(url.href);$('pairStatus').textContent='Link copied. Open it on your iPhone.';}catch{$('pairStatus').textContent='Open tracker.html on your iPhone and enter the code above.';}};
   void session.start();
  }catch(e){$('pairStatus').textContent=e.message||'Could not create pairing room.';}
 }
 $('approvePair').onclick=()=>pairLink?.approve();$('startPair').onclick=openPair;$('pairBtn').onclick=openPair;$('cancelPair').onclick=cancelPair;
  function keyboardStart(){if(startingCamera)return;started=true;$('intro').hidden=true;status('Keyboard / touch mode');prompt('Look at an object and press F to grab it.');}
 $('startCamera').onclick=enableCamera;$('startKeyboard').onclick=keyboardStart;
 $('cameraBtn').onclick=()=>{if(activeCamera){stopCamera();status('Keyboard / touch mode');prompt('Camera is off. Press F to grab.');}else enableCamera();};
 $('previewSize').onclick=()=>{
  const small=$('tracking').classList.toggle('compact');$('previewSize').textContent=small?'Larger':'Smaller';$('previewSize').setAttribute('aria-pressed',String(small));
 };
 $('calibrateBtn').onclick=calibrate;$('helpBtn').onclick=()=>{$('help').hidden=false;keys.clear();resetWalking();cancelCircleDrag(circleDrag);circleSeen=-Infinity;};$('closeHelp').onclick=()=>{$('help').hidden=true;};
 $('dragLook').onchange=()=>{cancelCircleDrag(circleDrag);circleSeen=-Infinity;};
 $('gestureMove').onchange=()=>resetLegWalk(walk);$('headLook').onchange=()=>{bodyMotion.headBase=null;bodyMotion.headSeen=-Infinity;};$('touchJump').onclick=()=>{jumpRequested=true;};
 $('clapEnabled').onchange=()=>{clapState.armed=false;clapState.lastPair=null;clapState.anchor=null;$('clapCount').hidden=!activeCamera||!$('clapEnabled').checked;};
 $('resetBtn').onclick=()=>{
  for(const h of hands)release(h,false);manualGrip=false;
  for(const o of objects){o.body.position.set(o.start.x,o.start.y,o.start.z);o.body.quaternion.set(0,0,0,1);o.body.velocity.set(0,0,0);o.body.angularVelocity.set(0,0,0);o.body.aabbNeedsUpdate=true;o.body.wakeUp();}
  player.pos.set(2.85,0,3.35);player.vel.set(0,0,0);player.vy=0;player.yaw=0;player.pitch=-.12;cancelCircleDrag(circleDrag);circleSeen=-Infinity;resetWalking();walk.count=0;clapState=createClapState();clapUntil=0;$('clapCount').textContent='Claps: 0';prompt('Room reset.');
 };
 function toggleManual(){
  if(mode==='camera'||!started||overlayOpen())return;
  const h=hands[1];if(h.held){release(h,true);manualGrip=false;prompt('Released.');}else{const ob=rayObject()||nearest(h);if(ob){grab(h,ob);manualGrip=true;prompt('Holding '+ob.name+' — press F to release.');}else prompt('Move closer and aim at a movable object.');}
 }
 $('touchGrab').onclick=toggleManual;
 addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyF'].includes(e.code)&&!overlayOpen()){e.preventDefault();keys.add(e.code);if(e.code==='KeyF'&&!e.repeat)toggleManual();}});
 addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());
 document.querySelectorAll('[data-key]').forEach(b=>{const key=b.dataset.key;b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(key);});for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>keys.delete(key));});
 renderer.domElement.addEventListener('pointerdown',e=>{if(!started||overlayOpen())return;renderer.domElement.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};});
 renderer.domElement.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;player.yaw-=(e.clientX-drag.x)*.003;player.pitch=clamp(player.pitch-(e.clientY-drag.y)*.003,-1.1,1);drag.x=e.clientX;drag.y=e.clientY;});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(name,()=>drag=null);
 addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&remote)cancelPair();});
 addEventListener('pagehide',()=>{pairLink?.close();activeCamera=false;closeHandWorker();closePose();cancelCircleDrag(circleDrag);if(stream)stream.getTracks().forEach(t=>t.stop());});
 function canMove(x,z){return !obstacles.some(o=>player.pos.y<o.top-.12&&Math.abs(x-o.x)<o.w/2+.32&&Math.abs(z-o.z)<o.d/2+.32);}
 function updatePlayer(dt,now){
  if(!started||overlayOpen()){player.vel.multiplyScalar(Math.exp(-dt*8));return;}
  const key=(...a)=>a.some(k=>keys.has(k)),forward=(key('KeyW','ArrowUp')?1:0)-(key('KeyS','ArrowDown')?1:0),side=(key('KeyD','ArrowRight')?1:0)-(key('KeyA','ArrowLeft')?1:0);
  player.yaw+=((key('KeyQ')?1:0)-(key('KeyE')?1:0))*dt*1.5;
  // The circle acts like a held mouse button. Only the measured drag delta
  // changes the view; keeping the hand still or opening it stops rotation.
  const look=activeCamera&&$('dragLook').checked?consumeCircleDrag(circleDrag,now,dt):{yaw:0,pitch:0};
  $('crosshair').classList.toggle('dragging',activeCamera&&circleDrag.owner!==null);
  const head=activeCamera&&$('headLook').checked?consumeHeadSteering(bodyMotion,now,dt,Number($('lookSensitivity').value)):{yaw:0,pitch:0};
  player.yaw+=look.yaw;player.pitch=clamp(player.pitch+look.pitch,-1.1,1);
  if(circleDrag.owner===null){player.yaw+=head.yaw;player.pitch=clamp(player.pitch+head.pitch,-1.1,1);}
  const facing=player.yaw,dir=V(Math.sin(facing)*-forward+Math.cos(facing)*side,0,-Math.cos(facing)*forward-Math.sin(facing)*side);
  if(dir.lengthSq()>0)dir.normalize().multiplyScalar(3.2);
  // Consume only distance earned by observed upward knee motion.
  // Keyboard inertia is independent: leg tracking cannot leave residual velocity.
  const crouch=activeCamera?crouchAmount(bodyMotion,now):0;
  const earned=activeCamera&&$('gestureMove').checked?consumeLegDistance(walk,now,dt,Number($('strideScale').value)):0;
  const legDistance=crouch<.25&&player.grounded?earned:0;
  dir.clampLength(0,3.2);
  player.vel.lerp(dir,1-Math.exp(-dt*(activeCamera?38:9)));
  const motion=player.vel.clone().multiplyScalar(dt);
  motion.add(V(-Math.sin(facing)*legDistance,0,-Math.cos(facing)*legDistance));
  const nx=clamp(player.pos.x+motion.x,-14.55,14.55),nz=clamp(player.pos.z+motion.z,-14.55,14.55);
  if(canMove(nx,player.pos.z))player.pos.x=nx;else player.vel.x=0;
  if(canMove(player.pos.x,nz))player.pos.z=nz;else player.vel.z=0;
  const detectedJump=activeCamera&&consumeBodyJump(bodyMotion,now);
  if((key('Space')||jumpRequested||detectedJump)&&player.grounded){player.vy=4.5;player.grounded=false;}
  jumpRequested=false;player.vy-=9.8*dt;const prevY=player.pos.y;player.pos.y+=player.vy*dt;
  let ground=0;for(const o of obstacles)if(Math.abs(player.pos.x-o.x)<o.w/2&&Math.abs(player.pos.z-o.z)<o.d/2&&prevY>=o.top-.1)ground=Math.max(ground,o.top);
  if(player.pos.y<=ground){player.pos.y=ground;player.vy=0;player.grounded=true;}else player.grounded=false;
  eyeHeight=damp(eyeHeight,1.65-.73*crouch,dt,8);
  const lean=activeCamera&&now-body.time<400?torsoLean(avatarPose):{x:0,z:0};
  leanOffset.lerp(V(Math.abs(lean.x)>.045?lean.x*.32:0,0,Math.abs(lean.z)>.045?lean.z*.32:0),1-Math.exp(-dt*6));
  avatarOrigin.copy(player.pos).add(V(0,eyeHeight,0));
  avatarQ.setFromEuler(new THREE.Euler(fullView?0:player.pitch,player.yaw,0,'YXZ'));
  if(fullView){
   const offset=V(0,1.55,4.4).applyAxisAngle(UP,player.yaw);
   camera.position.copy(avatarOrigin).add(offset);
   camera.position.x=clamp(camera.position.x,-14.65,14.65);camera.position.z=clamp(camera.position.z,-14.65,14.65);
   camera.lookAt(avatarOrigin.clone().add(V(0,-.65,0)));
  }else{
   camera.position.copy(avatarOrigin).add(leanOffset.clone().applyAxisAngle(UP,player.yaw));
   camera.rotation.set(clamp(player.pitch,-1.12,1),player.yaw,0,'YXZ');
   avatarOrigin.copy(camera.position);
  }
  camera.updateMatrixWorld();
 }
 function fallbackPoints(h){
  const out=[V(0,0,0)];const close=h===hands[1]&&manualGrip;
  const thumb=h.side===1?-.085:.085;
  out.push(V(thumb,-.025,.015),V(thumb*1.4,.025,.005),V(thumb*1.45,.065,close?.06:0),V(thumb*1.2,.105,close?.065:0));
  for(let i=0;i<4;i++){const x=(i-1.5)*.045*(h.side===1?1:-1), length=[.16,.19,.176,.14][i];out.push(V(x,.025,0),V(x,.025+length*.34,close?.015:0),V(x,.025+length*.67,close?.065:0),V(x,close?.062:.025+length,close?.11:0));}
  return out;
 }
 function drawHand(h,dt,now){
  const age=now-h.seen,tracked=activeCamera&&age<700&&!!h.raw,fresh=tracked&&h.observed&&age<420;
  const arm=activeCamera?bodyArm(body,h.i,now,Number($('sensitivity').value)):null;
  const bodyFresh=!!arm&&arm.fresh;
  h.valid=tracked;h.group.visible=true;
  // Visible avatar arms are independent from tracking confidence. A prolonged loss
  // relaxes them to rest, stops gestures and safely releases held items.
  if(activeCamera&&!tracked){
   h.motion.length=0;
   if(h.held)release(h,false);
   if(h.raw){clearGrip(h);h.raw=null;h.rawWorld=null;}
   h.stroke=0;h.measureVel.set(0,0,0);
  }
  if(!activeCamera)h.target.set(h.side*(h.held?.25:.46),h.held?-.25:-.48,h.held?-1.35:-.97);
  let renderTarget=activeCamera?restingHandTarget(h.side,h.target,age,tracked):h.target;
  if(activeCamera&&arm&&!fresh&&!h.held)renderTarget=restingHandTarget(h.side,arm.wrist,now-arm.time,true);
  if(bodyFresh&&!fresh&&!h.held)renderTarget=arm.wrist;
  if(activeCamera&&h.held&&tracked&&!fresh)renderTarget=h.target;
  if(activeCamera&&fresh&&age<130){
   renderTarget=predictPoint(h.target,h.measureVel,Math.min(.060,Math.max(0,(now-h.sampleTime)/1000)),h.held?.065:.10);
  }
  const anchor=fullView&&avatarPose?.[h.i===0?11:12]&&now-body.time<600?avatarPose[h.i===0?11:12]:null;
  const fallbackShoulder=anchor?V(anchor.x,anchor.y,anchor.z):fullView?V(h.side*.22,-.40,0):V(h.side*.37,-.55,-.64),directions=arm&&now-arm.time<320?armDirections(arm.triangle,arm.imageTriangle):null;
  let rig=null;
  const shoulderTarget=fallbackShoulder.clone();
  if(directions){
   // First-person shoulders remain anchored; full-body mode uses the actual torso anchors.
   if(!h.shoulderLocal)h.shoulderLocal=shoulderTarget.clone();
   else h.shoulderLocal.lerp(shoulderTarget,1-Math.exp(-dt*35));
   const a=V(directions.upper.x,directions.upper.y,directions.upper.z),b=V(directions.lower.x,directions.lower.y,directions.lower.z);
   if(!h.armUpper||!h.armLower){h.armUpper=a;h.armLower=b;}
   else{
    const f=1-Math.exp(-dt*38);h.armUpper.lerp(a,f).normalize();h.armLower.lerp(b,f).normalize();
    if(h.armUpper.lengthSq()<.1)h.armUpper.copy(a);if(h.armLower.lengthSq()<.1)h.armLower.copy(b);
   }
   if(directions.straight){h.armUpper.add(h.armLower).normalize();if(h.armUpper.lengthSq()<.1)h.armUpper.copy(a);h.armLower.copy(h.armUpper);}
   rig=articulatedArm(h.shoulderLocal,{upper:h.armUpper,lower:h.armLower},fullView?.31:.58,fullView?.29:.54);
   if(fullView&&avatarPose&&now-body.time<450){
    const ids=h.i===0?[11,13,15]:[12,14,16],parts=ids.map(i=>avatarPose[i]);
    if(parts.every(Boolean))rig={shoulder:parts[0],elbow:parts[1],wrist:parts[2]};
   }else if(!fullView)rig=fitVisibleArm(rig,camera.aspect,camera.fov);
  }else{h.armUpper=h.armLower=null;}
  const visible=rig?rig.wrist:fullView?renderTarget:activeCamera?fitTrackedWrist(renderTarget,camera.aspect,camera.fov):visibleHandPoint(renderTarget,camera.aspect,camera.fov),target=V(visible.x,visible.y,visible.z);
  h.lastLocal.copy(h.local);
  // Both bone directions were smoothed together, so do not independently
  // delay the wrist: doing so would stretch/bend the fixed-length rig.
  if(rig||!h.init)h.local.copy(target);
  else h.local.lerp(target,1-Math.exp(-dt*(activeCamera?(fresh?62:22):19)));
  if(!h.init)h.lastLocal.copy(h.local);
  const center=h.local.clone().applyQuaternion(avatarQ).add(avatarOrigin);
  center.set(clamp(center.x,-14.89,14.89),clamp(center.y,.08,4.77),clamp(center.z,-14.89,14.89));
  h.lastWorld.copy(h.world);h.world.copy(center);
  if(h.init){const v=h.world.clone().sub(h.lastWorld).divideScalar(Math.max(dt,.006)).clampLength(0,9);h.vel.lerp(v,.32);}else h.vel.set(0,0,0);
  let desired=null;
  if(h.ambiguous&&tracked&&h.posePoints)desired=h.posePoints.map(p=>p.clone());
  if(tracked&&!desired){const fused=sampleHandPose(h.shape,now,fresh&&age<130&&!h.closed);if(fused)desired=fused.map(p=>V(p.x,p.y,p.z));}
  if(!desired)desired=fallbackPoints(h);
  if(!h.posePoints)h.posePoints=desired;else{
   // Fast motion follows fingers almost directly; still ones damp tiny jitter.
   h.posePoints.forEach((p,i)=>{
    const distance=p.distanceTo(desired[i]),rate=activeCamera?(fresh?clamp(36+distance*1500,36,100):20):30;
    p.lerp(desired[i],1-Math.exp(-dt*rate));
   });
  }
  const points=h.posePoints;
  // Determine 3D palm orientation from the finger basis, using a stable camera-relative frame.
  const across=points[5].clone().sub(points[17]).normalize(),up=points[9].clone().sub(points[0]).normalize(),normal=across.clone().cross(up).normalize();
  if(normal.lengthSq()>.01){const y=normal.clone().cross(across).normalize(),m=new THREE.Matrix4().makeBasis(across,y,normal);const q=new THREE.Quaternion().setFromRotationMatrix(m).premultiply(avatarQ);if(h.init)h.palmQ.slerp(q,1-Math.exp(-dt*38));else h.palmQ.copy(q);}
  const wp=points.map(p=>p.clone().applyQuaternion(avatarQ).add(center));
  h.palm.position.copy(wp[0]).lerp(wp[9],.52);h.palm.quaternion.copy(h.palmQ);
  h.palm.scale.set(clamp(wp[5].distanceTo(wp[17])*.62,.048,.125),clamp(wp[0].distanceTo(wp[9])*.65,.055,.13),.047);
  // Highlight the clutch, not the arm attachment.
  const viewClutch=activeCamera&&circleDrag.owner===h.i&&now-circleDrag.received<300;
  wp.forEach((p,i)=>h.dots[i].position.copy(p));segments.forEach(([a,b],i)=>tube(h.bones[i],wp[a],wp[b],i%4===0?.027:.019));
  // Use the measured articulated elbow, retaining the anatomical shoulder.
  // If pose is unavailable, fall back to the existing resting arm geometry.
  const wrist=wp[0],wristLocal=wrist.clone().sub(avatarOrigin).applyQuaternion(avatarQ.clone().invert());
  if(!rig){
   if(!h.shoulderLocal)h.shoulderLocal=fallbackShoulder.clone();else h.shoulderLocal.lerp(fallbackShoulder,1-Math.exp(-dt*22));
  }
  const fallbackElbow=armElbow(h.side,h.shoulderLocal,wristLocal);
  const elbowLocal=rig?V(rig.elbow.x,rig.elbow.y,rig.elbow.z):V(fallbackElbow.x,fallbackElbow.y,fallbackElbow.z);
  h.elbowLocal=elbowLocal;
  const shoulder=(rig?V(rig.shoulder.x,rig.shoulder.y,rig.shoulder.z):h.shoulderLocal.clone()).applyQuaternion(avatarQ).add(avatarOrigin),elbow=elbowLocal.clone().applyQuaternion(avatarQ).add(avatarOrigin);
  tube(h.upperArm,shoulder,elbow,.078);
  tube(h.forearm,elbow,wrist,.060);
  [elbow,wrist].forEach((p,i)=>h.joints[i].position.copy(p));
  const cuffA=elbow.clone().lerp(shoulder,.19),cuffB=wrist.clone().lerp(elbow,.19);
  tube(h.cuffs[0],elbow,cuffA,.086);tube(h.cuffs[1],wrist,cuffB,.067);
  if(activeCamera&&fresh&&started&&!overlayOpen()){
   recordMotion(h.motion,h.local,h.sampleTime);
   if(h.closed&&!h.lastClosed){const o=nearest(h);if(o){grab(h,o);prompt('Holding '+o.name+' — open to release.');}}
   if(!h.closed&&h.lastClosed&&h.held){release(h,true);prompt('Released.');}
  }
  if(fresh||!activeCamera)h.lastClosed=h.closed;h.init=true;
  if(h.held){
   const o=h.held,p=h.world.clone().add(V(0,-.06,-.1).applyQuaternion(avatarQ));
   p.set(clamp(p.x,-14.92+o.radius,14.92-o.radius),clamp(p.y,o.radius+.02,4.9-o.radius),clamp(p.z,-14.92+o.radius,14.92-o.radius));
   const q=h.palmQ.clone().multiply(o.grabQ);
   o.body.position.set(p.x,p.y,p.z);o.body.quaternion.set(q.x,q.y,q.z,q.w);o.body.velocity.set(0,0,0);o.body.angularVelocity.set(0,0,0);o.body.aabbNeedsUpdate=true;
  }
  const el=$(h.i===0?'leftStatus':'rightStatus'),label=(h.i===0?'L':'R')+' · '+(h.held?oName(h.held):viewClutch?'View drag':tracked?(fresh?(h.closed?'Closed':'Open'):'Recovering'):bodyFresh?'Arm tracked · estimated hand':activeCamera?'Resting · untracked':'Manual');if(el.textContent!==label)el.textContent=label;el.className=h.held?'holding':viewClutch?'view-drag':tracked||bodyFresh?'live':'';
 }
 const oName=o=>o.name;
 let prev=performance.now(),tick=0;
 camera.position.set(2.85,1.65,3.35);camera.rotation.x=-.12;
 $('viewBtn').onclick=()=>{fullView=!fullView;$('viewBtn').textContent=fullView?'First person':'Full body';$('viewBtn').setAttribute('aria-pressed',String(fullView));for(const h of hands){h.shoulderLocal=null;h.motion.length=0;} };
 function frame(now){
  requestAnimationFrame(frame);const dt=Math.min(.09,(now-prev)/1000||1/60);prev=now;
  if(remote&&!remotePaused&&now-remoteLast>600)pauseRemote('Motion data paused · waiting for iPhone');
  updatePlayer(dt,now);world.step(1/60,dt,5);
  for(const o of objects){o.mesh.position.copy(o.body.position);o.mesh.quaternion.copy(o.body.quaternion);}
  hands.forEach(h=>drawHand(h,dt,now));drawFullBody(now);
  for(const o of objects)if(o.holder){o.mesh.position.copy(o.body.position);o.mesh.quaternion.copy(o.body.quaternion);}
  if(activeCamera){++tick;if(tick%20===0)refreshTrackingLabel(now);}
  // Update expensive shadows less often during camera inference.
  if(activeCamera&&tick%6===0)renderer.shadowMap.needsUpdate=true;
  if(now>clapUntil&&$('clapCount').classList.contains('clap-active'))$('clapCount').classList.remove('clap-active');
  renderer.render(scene,camera);
 }
 status('Ready');requestAnimationFrame(frame);
}
