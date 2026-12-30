// Original webcam-driven physics test. Camera frames remain local.
import {assignHands,createHandIdentity,armElbow,palmSize,strokeSpeed,adaptivePoint,stableGrip,damp,predictPoint,createClapState,clapPalm,updateClap,visibleHandPoint,restingHandTarget,worldPalmMetrics} from './tracking-core.js?v=0.8.0';
import {BODY_CONNECTIONS,createBodyState,updateBody,calibrateBody,bodyArm,poseHandSlots,mapBodyPoint,getJoint} from './pose-core.js?v=0.8.0';
import {horizontalPalm,createWallPush,virtualWallPush,virtualWallHolds} from './row-drive-core.js?v=0.8.0';
import {createMotionController,resetMotion,updateMotionController,consumeMotionJump,markVirtualJump,contactMask,motionLabel,jumpLabel} from './motion-controller-core.js?v=0.8.0';
import {createBoundDrive,resetBoundDrive,cancelBoundDrive,stepBoundDrive,boundTuck} from './bound-drive-core.js?v=0.8.0';
import {floorStanceWeight,updateStrokePlant} from './ground-push-core.js?v=0.8.0';
import {motionFrame,motionHandSample,motionPoseSamples} from './motion-input-core.js?v=0.8.0';
import {drivePalmOpen} from './arm-drive-core.js?v=0.8.0';
import {createNaturalHand,updateNaturalHand,sampleNaturalHand} from './natural-hand-core.js?v=0.8.0';
import {createRangeState,chooseTrackingRegion,pixelRegion,mapFrameLandmarks,handInputWidth,FULL_FRAME,isFullFrame} from './range-core.js?v=0.8.0';
import {indexPose,createIndexSteer,resetIndexSteer,updateIndexSteer,consumeIndexSteer} from './index-steer-core.js?v=0.8.0';
import {createWristDepth,wristDepth} from './hand-pose-core.js?v=0.8.0';
import {openLink} from './pair-link.js?v=0.8.0';
import {decode,PROTOCOL} from './pair-core.js?v=0.8.0';
import {APE_ARM_LENGTHS,createStableArm,trackedArmGoal,smoothArmWrist,solveStableArm,continuousDirections} from './stable-arm-core.js?v=0.8.0';
import {createRenderBudget,stepRenderBudget,inferenceLimit} from './performance-core.js?v=0.8.0';
import {createBodyMotion,resetBodyMotion,updateBodyMotion,crouchAmount} from './body-motion-core.js?v=0.8.0';
import {handsOverlap,recordThrowMotion,measuredThrowVelocity,metricGrip} from './interaction-core.js?v=0.8.0';
import {fullBodyPoints,torsoLean} from './full-body-core.js?v=0.8.0';
import {boxBounds,distanceToBox,moveContact,pushImpulse,rotatedHalf,updatePress} from './contact-core.js?v=0.8.0';
import {APE_EYE_HEIGHT,apeBodyPose,apeUpperBody} from './ape-body-core.js?v=0.8.0';
import {createClimb,resetClimb,updateClimb,climbAnchor,climbing,consumeClimb,releaseClimb,roomWallHolds} from './climb-core.js?v=0.8.0';
import {createMotionPredictor,updateMotionPredictor,predictMotion,updatePalmCalibration} from './adaptive-motion-core.js?v=0.8.0';
import {createDeviceLook,deviceLookActive,enableDeviceLook,recenterDeviceLook,invalidateDeviceLook,updateDeviceLook,consumeDeviceLook} from './device-look-core.js?v=0.8.0';
import {circlePose} from './drag-core.js?v=0.8.0';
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
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x776829);scene.fog=new THREE.Fog(0x71602b,16,38);
 const camera=new THREE.PerspectiveCamera(71,innerWidth/innerHeight,.035,65);
 camera.rotation.order='YXZ';
 const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
 let renderBudget=createRenderBudget(innerWidth,innerHeight,devicePixelRatio);renderer.setPixelRatio(renderBudget.scale);renderer.setSize(innerWidth,innerHeight);
 renderer.shadowMap.enabled=false;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
 $('game').append(renderer.domElement);
 const world=new C.World({gravity:new C.Vec3(0,-9.81,0)});world.broadphase=new C.SAPBroadphase(world);world.solver.iterations=7;world.allowSleep=true;
 const surface=new C.Material('surface'), movable=new C.Material('movable'), rubber=new C.Material('rubber');
 world.addContactMaterial(new C.ContactMaterial(surface,movable,{friction:.58,restitution:.12}));
 world.addContactMaterial(new C.ContactMaterial(surface,rubber,{friction:.7,restitution:.69}));
 world.addContactMaterial(new C.ContactMaterial(movable,movable,{friction:.42,restitution:.17}));
 world.addContactMaterial(new C.ContactMaterial(rubber,movable,{friction:.52,restitution:.53}));
 const mat=(color,roughness=.75,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
 const wall=mat(0xe0bd29,.8),floor=mat(0xcba622,.85),ceiling=mat(0xf1d266,.8),trim=mat(0xa78d37),edge=mat(0xf9dc72),dark=mat(0x37372b,.65),tableMat=mat(0xb7a36b),steel=mat(0x6a6654,.46,.24);
 const objects=[],obstacles=[],staticBounds=[],decorations=[];
 function meshBox(x,y,z,w,h,d,m,shadow=true){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);mesh.castShadow=shadow;mesh.receiveShadow=shadow;scene.add(mesh);if(!shadow)decorations.push(mesh);return mesh;}
 function physicalBox(x,y,z,w,h,d,m,{mass=0,walkBlock=false,name='Crate',material=movable}={}){
  const mesh=meshBox(x,y,z,w,h,d,m);const body=new C.Body({mass,material:mass?material:surface,shape:new C.Box(new C.Vec3(w/2,h/2,d/2)),position:new C.Vec3(x,y,z),linearDamping:.11,angularDamping:.26});
  world.addBody(body);if(walkBlock){const entry={x,z,w,d,top:y+h/2};obstacles.push(entry);mesh.userData.walkBlock=entry;}
  if(!mass){const entry=boxBounds(V(x,y,z),V(w/2,h/2,d/2));staticBounds.push(entry);mesh.userData.contactBox=entry;mesh.userData.physicsBody=body;}
  if(mass)objects.push({name,mesh,body,start:V(x,y,z),half:V(w/2,h/2,d/2),radius:Math.max(w,h,d)/2,holder:null,support:null,mass});
  return mesh;
 }
 function ball(x,y,z,r,color,name,mass=.55){const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,24,16),mat(color,.52));mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);const body=new C.Body({mass,material:rubber,shape:new C.Sphere(r),position:new C.Vec3(x,y,z),linearDamping:.09,angularDamping:.12});world.addBody(body);objects.push({name,mesh,body,start:V(x,y,z),half:V(r,r,r),radius:r,holder:null,support:null,mass});return mesh;}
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
 scene.add(new THREE.HemisphereLight(0xffe5a0,0x76623e,1.25));
 const key=new THREE.DirectionalLight(0xffedb8,1.65);key.position.set(-4,9,6);key.castShadow=true;key.shadow.mapSize.set(768,768);Object.assign(key.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:.3,far:30});key.shadow.bias=-.0004;key.shadow.normalBias=.025;scene.add(key);
 const emissive=new THREE.MeshStandardMaterial({color:0xfff6ce,emissive:0xffe7a1,emissiveIntensity:1.25});
 for(let x=-12;x<=12;x+=6)for(let z=-12;z<=12;z+=6){meshBox(x,4.97,z,2.1,.07,.64,steel,false);meshBox(x,4.92,z,1.96,.035,.48,emissive,false);}
 function label(text,x,y,z,rotation=0){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;const g=canvas.getContext('2d');g.fillStyle='#31301e';g.fillRect(0,0,512,160);g.strokeStyle='#f7d96c';g.lineWidth=4;g.strokeRect(8,8,496,144);g.fillStyle='#fbe285';g.font='bold 45px monospace';g.textAlign='center';g.textBaseline='middle';g.fillText(text,256,80);
  const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Mesh(new THREE.PlaneGeometry(3.2,1),new THREE.MeshBasicMaterial({map:t}));s.position.set(x,y,z);s.rotation.y=rotation;scene.add(s);
 }
 label('GILLA',0,3.1,-14.98);
 label('MOTION TEST',-14.98,3.1,0,Math.PI/2);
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
 // Reachable interaction station with a virtual button and a sliding test door.
 table(2.88,1.74,1.58,.76,.84);
 physicalBox(2.48,1.10,1.90,.34,.34,.34,mat(0x6b9a87),{mass:.8,name:'Practice cube'});
 ball(2.95,1.10,1.89,.19,0xaac5cf,'Practice ball',.45);
 physicalBox(3.27,1.06,1.86,.27,.27,.27,mat(0x8d6fbd),{mass:.65,name:'Small violet block'});
 physicalBox(4.03,.64,1.66,.28,1.28,.30,steel,{walkBlock:true});
 const panel=physicalBox(4.03,1.35,1.66,.34,.34,.24,dark);
 const buttonMat=mat(0xe5a45c,.38),button=meshBox(4.03,1.35,1.805,.18,.16,.07,buttonMat);
 const switchPoint=V(4.03,1.35,1.86),buttonState={down:false,last:-Infinity};let doorOpen=false;
 const lightSwitchPoint=V(1.91,1.35,1.86),lightState={down:false,last:-Infinity},lightMat=mat(0x82c6d2,.4);let lightsOn=true;
 physicalBox(1.91,.64,1.66,.25,1.28,.30,steel,{walkBlock:true});
 physicalBox(1.91,1.35,1.66,.28,.30,.24,dark);
 const lightButton=meshBox(1.91,1.35,1.805,.17,.15,.07,lightMat);
 ball(2.72,1.01,1.63,.074,0xc7b271,'Brass token',.17);
 physicalBox(1.54,1.42,-1.8,2.32,2.84,.26,wall,{walkBlock:true});
 physicalBox(6.06,1.42,-1.8,2.32,2.84,.26,wall,{walkBlock:true});
 const door=physicalBox(3.8,1.25,-1.8,1.92,2.50,.18,steel,{walkBlock:true});
 label('DOOR TEST',3.8,2.92,-1.64);
 // An original climbing practice panel. The blue holds are virtual grip targets.
 physicalBox(-2.05,2.22,-1.8,2.26,4.44,.28,mat(0x807d69),{walkBlock:true});
 const climbHolds=[],holdMats=[mat(0x9cbbcc,.6),mat(0x77a4b4,.6)];
 for(let row=0;row<8;row++)for(let side=0;side<2;side++){
  const x=-2.05+(side===0?-.43:.43)+(row%2?.13:-.13),y=.68+row*.47,z=-1.49;
  meshBox(x,y,-1.57,.27,.13,.18,holdMats[row%2],false);
  climbHolds.push({id:row*2+side,x,y,z});
 }
 label('CLIMB',-2.05,4.58,-1.64);
 const mirrorFrame=meshBox(1.54,1.47,-1.642,1.88,2.59,.053,steel);
 const mirrorFallback=meshBox(1.54,1.47,-1.605,1.72,2.44,.008,mat(0x779298,.18,.72));
 let mirror=null,mirrorFrameTime=-Infinity,mirrorLoading=false;
 // Optional reflective surface loaded from the same pinned Three.js release.
 async function setupMirror(){
  if(mirror||mirrorLoading||!$('mirrorEnabled').checked)return;mirrorLoading=true;
  try{
   const {Reflector}=await import(CDN+'three@0.160.0/examples/jsm/objects/Reflector.js');
   const m=new Reflector(new THREE.PlaneGeometry(1.72,2.44),{color:0xbdc5c6,textureWidth:256,textureHeight:320,clipBias:.003});
   m.position.set(1.54,1.47,-1.592);const draw=m.onBeforeRender;
   m.onBeforeRender=function(...args){
    const now=performance.now();if(now-mirrorFrameTime<180||!$('mirrorEnabled').checked)return;
    mirrorFrameTime=now;const oldH=head.visible,oldB=bodyGroup.visible,oldN=neck.visible;
    head.visible=true;bodyGroup.visible=true;neck.visible=true;for(const m of headDetails)m.visible=true;
    try{draw.apply(this,args);}finally{head.visible=oldH;bodyGroup.visible=oldB;neck.visible=oldN;for(const m of headDetails)m.visible=oldH;}
   };
   mirror=m;scene.add(m);mirrorFallback.visible=false;
  }catch(err){console.warn('Mirror rendering unavailable',err);$('mirrorEnabled').checked=false;}finally{mirrorLoading=false;}
 }
 // A low step platform for basic player collision experiments.
 for(let i=0;i<3;i++)physicalBox(-9,.15*(i+1),5-i*.85,2.5,.3*(i+1),.85,tableMat,{walkBlock:true});
 const decoGroups=new Map(),boxGeo=new THREE.BoxGeometry(1,1,1);
 for(const m of decorations){const arr=decoGroups.get(m.material)||[];arr.push(m);decoGroups.set(m.material,arr);}
 for(const [material,list] of decoGroups){
  const batch=new THREE.InstancedMesh(boxGeo,material,list.length),matrix=new THREE.Matrix4();
  list.forEach((m,i)=>{const p=m.geometry.parameters;matrix.compose(m.position,m.quaternion,V(p.width,p.height,p.depth));batch.setMatrixAt(i,matrix);scene.remove(m);m.geometry.dispose();});
  batch.instanceMatrix.needsUpdate=true;batch.castShadow=false;batch.receiveShadow=false;scene.add(batch);
 }
 const player={pos:V(10.5,0,7.5),vy:0,grounded:true,vel:V(),yaw:0,pitch:-.20};
 let joystick=createIndexSteer(),pointSeen=-Infinity,lastCalibrationStatus='';
 const deviceLook=createDeviceLook();let lookRequest=0,lookPending=false,lookTimeout=null;
 const walk=createMotionController(),bounds=createBoundDrive(),bodyMotion=createBodyMotion(),climb=createClimb(),wallMomentum=V();let eyeHeight=APE_EYE_HEIGHT,jumpRequested=false,lastGestureJump=-Infinity,floorBlend=0,floorReady=0,floorContact=0,floorSeen=-Infinity;
 const avatarQ=new THREE.Quaternion(),avatarOrigin=V(10.5,APE_EYE_HEIGHT,7.5),bodyQ=new THREE.Quaternion(),bodyOrigin=V(10.5,APE_EYE_HEIGHT,7.5);let fullView=false,avatarPose=null;const leanOffset=V();let gaitPhase=0,bodyCrouch=0,bodyWalking=false;
 const handMat=[mat(0xc9c7ab,.80),mat(0xc9c7ab,.80)],fingerMat=[mat(0xd6d1b6,.82),mat(0xd6d1b6,.82)],armMat=mat(0x98aaa0,.95);
 for(const m of [...handMat,...fingerMat,armMat]){m.emissive.setHex(0x425252);m.emissiveIntensity=.23;}
 const chains=[[0,1,2,3,4],[0,5,6,7,8],[0,9,10,11,12],[0,13,14,15,16],[0,17,18,19,20]];
 const segments=chains.flatMap(ch=>ch.slice(1).map((v,i)=>[ch[i],v]));
 const fingerSegments=segments.filter(([a,b])=>a!==0||b===1);
 const sphereGeo=new THREE.SphereGeometry(1,10,8),cylGeo=new THREE.CylinderGeometry(1,1,1,10);
 const UP=V(0,1,0),floorMarkGeo=new THREE.CircleGeometry(1,16),floorMarkMat=new THREE.MeshBasicMaterial({color:0x362e0f,transparent:true,opacity:.20,depthWrite:false});
 function tube(mesh,a,b,r){let delta=b.clone().sub(a);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.scale.set(r,Math.max(.001,delta.length()),r);mesh.quaternion.setFromUnitVectors(UP,delta.normalize());}
 function newHand(side,i){
  const group=new THREE.Group();scene.add(group);
  const palm=new THREE.Mesh(sphereGeo,handMat[i]);palm.scale.set(.092,.12,.052);group.add(palm);
  const floorMark=new THREE.Mesh(floorMarkGeo,floorMarkMat);floorMark.rotation.x=-Math.PI/2;floorMark.scale.set(.11,.17,1);floorMark.visible=false;group.add(floorMark);
  const dots=Array.from({length:21},(_,j)=>{const m=new THREE.Object3D();m.scale.setScalar(j===0?.035:j%4===0?.015:.018);return m;});
  const bones=fingerSegments.map(()=>new THREE.Object3D());
  const digitDots=new THREE.InstancedMesh(sphereGeo,fingerMat[i],dots.length),digitBones=new THREE.InstancedMesh(cylGeo,handMat[i],bones.length);
  for(const m of [digitDots,digitBones]){m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.frustumCulled=false;m.castShadow=false;m.receiveShadow=false;group.add(m);}
  const upperArm=new THREE.Mesh(cylGeo,armMat),forearm=new THREE.Mesh(cylGeo,armMat);
  const joints=[.097,.076].map(radius=>{const joint=new THREE.Mesh(sphereGeo,armMat);joint.scale.setScalar(radius);group.add(joint);return joint;});
  const cuffs=Array.from({length:2},()=>{const cuff=new THREE.Mesh(cylGeo,handMat[i]);cuff.visible=false;return cuff;});
  group.add(upperArm,forearm);for(const m of [palm,upperArm,forearm,...joints,...cuffs]){m.castShadow=true;m.receiveShadow=false;}
  return {side,i,group,palm,floorMark,floorAnchor:null,plantState:{id:null,anchor:null},floorWeight:0,rowSample:null,dots,bones,digitDots,digitBones,upperArm,forearm,joints,cuffs,rigState:createStableArm(APE_ARM_LENGTHS),local:V(side*.48,-.47,-1.05),target:V(side*.48,-.47,-1.05),world:V(),lastWorld:V(),lastLocal:V(),vel:V(),seen:-Infinity,observed:false,closed:false,lastClosed:false,held:null,raw:null,rawWorld:null,posePoints:null,shape:createNaturalHand(),depth:createWristDepth(),neutral:null,steerPoint:null,elbowLocal:null,shoulderLocal:null,depthFactor:1,reference:0,lastSize:0,previousPoint:null,imageVelocity:{x:0,y:0},previousMeasured:null,sampleTime:-Infinity,measureVel:V(),openSeen:-Infinity,gripState:{value:false,candidate:false,since:0,samples:0},stroke:0,palmQ:new THREE.Quaternion(),valid:false,init:false,motion:[],ambiguous:false,pinching:false,horizontal:false,pointing:false,wallPush:createWallPush(),predictor:createMotionPredictor(),palmCalibration:{}};
 }
 const hands=[newHand(-1,0),newHand(1,1)];
 // Full-body view uses the same captured joints, hands and physics objects.
 const bodyGroup=new THREE.Group();scene.add(bodyGroup);bodyGroup.visible=true;
 const bodyMat=armMat,pantsMat=armMat,shoeMat=handMat[0];
 function bodyShape(material,scale){const mesh=new THREE.Mesh(sphereGeo,material);mesh.scale.set(...scale);mesh.castShadow=true;mesh.receiveShadow=true;bodyGroup.add(mesh);return mesh;}
 const torso=bodyShape(bodyMat,[.30,.31,.19]),chest=bodyShape(bodyMat,[.34,.17,.20]),neck=bodyShape(bodyMat,[.12,.13,.12]),pelvis=bodyShape(pantsMat,[.24,.16,.17]),head=bodyShape(bodyMat,[.18,.18,.17]);
 const face=bodyShape(handMat[0],[.145,.112,.10]),ears=[-1,1].map(()=>bodyShape(bodyMat,[.055,.073,.04]));
 const eyeMat=mat(0x263531),eyes=[-1,1].map(()=>bodyShape(eyeMat,[.026,.026,.018]));
 const headDetails=[face,...ears,...eyes];

 let upperFrame=apeUpperBody(eyeHeight);
 const legs=[0,1].map(()=>({thigh:new THREE.Mesh(cylGeo,pantsMat),shin:new THREE.Mesh(cylGeo,pantsMat),knee:bodyShape(pantsMat,[.077,.077,.077]),shoe:bodyShape(shoeMat,[.066,.062,.15])}));
 for(const l of legs)for(const m of [l.thigh,l.shin]){m.castShadow=m.receiveShadow=true;bodyGroup.add(m);}
 let displayedBody=null;
 function drawFullBody(now,dt){
  bodyGroup.visible=fullView||($('bodyVisible').checked&&player.pitch<-.45);
  const raw=apeBodyPose(eyeHeight,bodyCrouch,gaitPhase,bodyWalking,boundTuck(bounds));
  if(!displayedBody)displayedBody=Object.fromEntries(Object.entries(raw).map(([i,p])=>[i,V(p.x,p.y,p.z)]));
  for(const [i,p] of Object.entries(raw))displayedBody[i].lerp(V(p.x,p.y,p.z),1-Math.exp(-dt*32));
  const trans=p=>V(p.x,p.y,p.z).applyQuaternion(bodyQ).add(bodyOrigin),mid=displayedBody[23].clone().add(displayedBody[24]).multiplyScalar(.5);
  pelvis.position.copy(trans(mid));pelvis.quaternion.copy(bodyQ);
  torso.position.copy(trans(V(0,mid.y+.27,.10)));torso.quaternion.copy(bodyQ);
  upperFrame=apeUpperBody(eyeHeight,bodyCrouch);chest.position.copy(trans(upperFrame.chest));chest.quaternion.copy(bodyQ);
  neck.position.copy(trans(upperFrame.neck));neck.quaternion.copy(bodyQ);neck.visible=fullView;
  head.visible=fullView;head.position.copy(trans(V(0,-.015,.09)));head.quaternion.copy(bodyQ);
  face.position.copy(trans(V(0,-.05,-.065)));face.quaternion.copy(bodyQ);
  for(let i=0;i<2;i++){const side=i===0?-1:1;ears[i].position.copy(trans(V(side*.18,-.015,.06)));ears[i].quaternion.copy(bodyQ);eyes[i].position.copy(trans(V(side*.065,.015,-.151)));eyes[i].quaternion.copy(bodyQ);}
  for(const m of headDetails)m.visible=fullView;
  for(let i=0;i<2;i++){
   const l=legs[i],h=trans(displayedBody[23+i]),k=trans(displayedBody[25+i]),a=trans(displayedBody[27+i]),f=trans(displayedBody[31+i]);
   tube(l.thigh,h,k,.100);tube(l.shin,k,a,.077);l.knee.position.copy(k);l.shoe.position.copy(f);l.shoe.quaternion.copy(bodyQ);
  }
 }
 const video=$('video'),canvas=$('landmarks'),ctx=canvas.getContext('2d');
 const keys=new Set();let started=false,activeCamera=false,startingCamera=false,stream=null,handsModel=null,trackingToken=0,mode='keyboard';
 let handIdentity=createHandIdentity(),rangeState=createRangeState(),lastRange=FULL_FRAME,legacyCaptureRegion=FULL_FRAME,wideZoom=false;
 let handWorker=null,workerBusy=false,workerStarted=0,workerSequence=0,slowWorkerFrames=0,trackerName='AI',legacyLoading=false,legacyCaptureTime=0,trackingLatency=0,clapState=createClapState(),clapUntil=0;
 let body=createBodyState(),poseWorker=null,poseModel=null,poseBusy=false,poseStarted=0,poseLastSubmit=-Infinity,poseLatency=0,poseMode='off',poseLoadTimer=null,poseGeneration=0;
 let manualGrip=false,frameCount=0,trackingHz=0,lastHandPacket=-Infinity,lastLabel=0,lastPreview=-Infinity;
 const status=t=>{$('status').textContent=t;};const prompt=t=>{$('prompt').textContent=t;};
 let pairLink=null,remote=false,remoteWidth=0,remoteHeight=0,remoteLast=-Infinity,remotePaused=true,remoteSeq={};
 const captureWidth=()=>remote?remoteWidth:video.videoWidth;
 const captureHeight=()=>remote?remoteHeight:video.videoHeight;
 const captureAspect=()=>captureWidth()/(captureHeight()||1)||4/3;
 const overlayOpen=()=>!$('intro').hidden||!$('help').hidden||!$('pairPanel').hidden;
 let looseBounds=[],pushedThisFrame=new Set();
 function propBounds(o){const half=o.body.shapes[0] instanceof C.Sphere?o.half:rotatedHalf(o.half,o.body.quaternion);return boxBounds(o.body.position,half,o);}
 function contactBoxes(exclude=null){return staticBounds.concat(looseBounds.filter(b=>b.ref!==exclude));}
 function applyContacts(contacts,dt,allowed=true){
  if(!allowed)return;
  for(const hit of contacts){const o=hit.box.ref;if(!o||o.holder||pushedThisFrame.has(o))continue;
   const force=pushImpulse(hit,dt,o.mass);if(Math.hypot(force.x,force.y,force.z)<.001)continue;
   const p=V(hit.point.x,hit.point.y,hit.point.z).sub(V(o.body.position.x,o.body.position.y,o.body.position.z)).clampLength(0,o.radius);
   o.body.wakeUp();o.body.applyImpulse(new C.Vec3(force.x,force.y,force.z),new C.Vec3(p.x,p.y,p.z));pushedThisFrame.add(o);
  }
 }
 function rebaseGrip(h,o,manual=false){
  const q=new THREE.Quaternion(o.body.quaternion.x,o.body.quaternion.y,o.body.quaternion.z,o.body.quaternion.w),inv=h.palmQ.clone().invert();
  h.grabQ=inv.clone().multiply(q);
  h.grabOffset=manual?V(0,-.06,-.12):V(o.body.position.x,o.body.position.y,o.body.position.z).sub(h.world).applyQuaternion(inv);
 }
 function release(h,throwIt=true){
  if(!h.held)return;const o=h.held;h.held=null;
  if(o.support===h){o.support=null;o.dual=null;rebaseGrip(o.holder,o);h.motion.length=0;return;}
  if(o.support){o.holder=o.support;o.support=null;o.dual=null;rebaseGrip(o.holder,o);h.motion.length=0;return;}
  o.holder=null;o.dual=null;o.body.type=C.Body.DYNAMIC;o.body.mass=o.mass;o.body.updateMassProperties();o.body.collisionResponse=true;
  const v=throwIt&&!o.blocked?(activeCamera?V().copy(measuredThrowVelocity(h.motion,performance.now())).applyQuaternion(avatarQ):h.vel.clone().clampLength(0,7)):V();
  h.motion.length=0;o.body.velocity.set(v.x,v.y,v.z);o.body.angularVelocity.set(0,0,0);o.body.aabbNeedsUpdate=true;o.body.wakeUp();
 }
 function grab(h,o){
  if(!o||h.held||o.support||o.holder===h)return;
  h.motion.length=0;if(activeCamera&&h.previousMeasured)recordThrowMotion(h.motion,h.previousMeasured,h.sampleTime);h.held=o;
  rebaseGrip(h,o,!activeCamera);
  if(o.holder){
   o.support=h;rebaseGrip(o.holder,o);o.dual={axis:h.world.clone().sub(o.holder.world).normalize(),q:new THREE.Quaternion(o.body.quaternion.x,o.body.quaternion.y,o.body.quaternion.z,o.body.quaternion.w)};
   return;
  }
  o.holder=h;o.body.type=C.Body.KINEMATIC;o.body.velocity.set(0,0,0);o.body.angularVelocity.set(0,0,0);o.body.collisionResponse=false;o.blocked=false;o.body.wakeUp();
 }
 function nearest(h){
  let best=null,dist=activeCamera?(h.pinching?.12:.19):.44;
  for(const o of objects){if(o===h.held||o.support||activeCamera&&h.pinching&&o.radius>.16)continue;const b=propBounds(o),d=h.pinching&&h.fingerWorld?distanceToBox(h.fingerWorld[4].clone().lerp(h.fingerWorld[8],.5),b):Math.min(distanceToBox(h.world,b),...(h.fingerWorld||[]).filter((_,i)=>[4,8,12,16,20].includes(i)).map(p=>distanceToBox(p,b)));
   if(d<dist){dist=d;best=o;}
  }return best;
 }
 function moveHeld(o,dt){
  const h=o.holder;if(!h)return;
  const p=h.grabOffset.clone().applyQuaternion(h.palmQ).add(h.world);
  let q=h.palmQ.clone().multiply(h.grabQ);
  if(o.support){
   const b=o.support;p.add(b.grabOffset.clone().applyQuaternion(b.palmQ).add(b.world)).multiplyScalar(.5);
   const axis=b.world.clone().sub(h.world);
   if(o.dual&&o.dual.axis.lengthSq()>.5&&axis.lengthSq()>.003)q=new THREE.Quaternion().setFromUnitVectors(o.dual.axis,axis.normalize()).multiply(o.dual.q);
  }
  const half=o.body.shapes[0] instanceof C.Sphere?o.half:rotatedHalf(o.half,q);
  const old=V(o.body.position.x,o.body.position.y,o.body.position.z);
  const result=moveContact(old,p,half,contactBoxes(o));applyContacts(result.contacts,dt,!overlayOpen());
  const point=result.point;o.blocked=result.contacts.some(c=>c.into>.025);
  // A held object cannot be dragged through a table or wall.
  o.body.position.set(point.x,point.y,point.z);o.body.quaternion.set(q.x,q.y,q.z,q.w);o.body.velocity.set(0,0,0);o.body.angularVelocity.set(0,0,0);o.body.aabbNeedsUpdate=true;
 }
 function rayObject(){const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(0,0),camera);let hit=ray.intersectObjects(objects.filter(o=>!o.holder).map(o=>o.mesh),false)[0];return hit&&hit.distance<3.1?objects.find(o=>o.mesh===hit.object):null;}
 function clearGrip(h){
  h.closed=false;h.lastClosed=false;h.gripState={value:false,candidate:false,since:0,samples:0};
 }
 function resetWalking(){rawRowPose=[null,null];gestureFrame=null;resetMotion(walk);resetBoundDrive(bounds,walk.serial);wallMomentum.set(0,0,0);floorReady=floorContact=0;floorSeen=-Infinity;for(const h of hands){h.wallPush=createWallPush();h.floorAnchor=null;h.plantState={id:null,anchor:null};h.rowSample=null;}resetBodyMotion(bodyMotion);resetClimb(climb);jumpRequested=false;lastGestureJump=-Infinity;}
 function calibrate(){
  if(!activeCamera)return;
  const now=performance.now(),bodyCount=calibrateBody(body,now);let count=0;
  for(const h of hands){
   if(h.raw&&now-h.seen<420&&h.lastSize>.003){h.reference=h.lastSize;h.depth=createWristDepth();h.palmCalibration={};h.predictor=createMotionPredictor();h.neutral=h.steerPoint?{...h.steerPoint}:null;h.stroke=0;h.measureVel.set(0,0,0);count++;}
  }
  resetIndexSteer(joystick);pointSeen=-Infinity;resetWalking();
  if(!bodyCount&&!count){prompt('Keep your shoulders and hands visible for calibration.');return;}
  prompt('Calibrated. Use one or both palms for small backward strokes. Hold both hands slightly above shoulders until Ready, then lower together to jump.');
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
 let rawRowPose=[null,null],gestureFrame=null;
 function rowPose(i,capture){
  const p=rawRowPose[i];return p&&Math.abs(capture-p.stamp)<180?p:null;
 }
 function motionOptions(now){
  return {gain:Number($('strideScale').value),move:$('gestureMove').checked,
   airborne:!player.grounded&&!bounds.active,steer:joystick.owner,candidate:joystick.candidate,
   blocked:hands.map(h=>!!h.held||!!climbAnchor(climb,h.i,now))};
 }
 function acceptMotion(source,pair,stamp,now){
  if(!started||overlayOpen()||climbing(climb,now)){resetMotion(walk);cancelBoundDrive(bounds,walk);return;}
  updateMotionController(walk,source,pair,stamp,now,motionOptions(now));
 }
 function updateHands(res){
  if(!activeCamera)return;
  const now=performance.now(),capture=Number.isFinite(res.timestamp)?res.timestamp:now,aspect=captureAspect();
  if(now-capture>300)return;
  lastRange=res.region||FULL_FRAME;
  // Convert region-local image landmarks before identity assignment, body
  // fusion, grip detection, gestures, and preview. World landmarks stay metric.
  res={...res,multiHandLandmarks:mapFrameLandmarks(res.multiHandLandmarks,lastRange)};
  trackingLatency=damp(trackingLatency,Number.isFinite(res.latency)?res.latency:Math.max(0,now-capture),.05,10);
  const previous=hands.map(h=>({point:h.previousPoint,time:h.seen,velocity:h.imageVelocity,held:!!h.held}));
  const lookPair=[null,null],rowPair=[null,null],walkFrame=body.frame&&Math.abs(capture-body.frame.time)<250?body.frame:null;
  // Always update temporal identity, even when pose anchors supply the slots.
  const identitySlots=assignHands(res.multiHandLandmarks,res.multiHandedness,previous,now,handIdentity);
  const poseAssigned=poseHandSlots(res.multiHandLandmarks,body,capture,aspect),assigned=poseAssigned||identitySlots;
  const anchors=[15,16].map(i=>getJoint(body,i,capture,250));
  const overlapping=handsOverlap(res.multiHandLandmarks,aspect,anchors);
  const slots=overlapping&&!poseAssigned?[null,null]:assigned;
  for(const h of hands)h.ambiguous=overlapping&&!poseAssigned;
  if(Number.isFinite(lastHandPacket)){const hz=1000/Math.max(1,now-lastHandPacket);trackingHz=trackingHz?trackingHz*.8+hz*.2:hz;}
  lastHandPacket=now;const palms=[null,null];
  for(let i=0;i<2;i++){
   const h=hands[i],lms=slots[i];h.observed=!!lms;if(!lms){
    if(overlapping||now-h.seen>190)h.motion.length=0;
    continue;
   }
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
   if(first){h.raw=lms.map(p=>({...p}));h.stroke=0;h.measureVel.set(0,0,0);h.previousMeasured=null;h.predictor=createMotionPredictor();h.palmCalibration={};h.reference=0;h.depth=createWristDepth();clearGrip(h);}
   else{
    const f=1-Math.exp(-dt*46);
    h.raw=h.raw.map((p,j)=>({x:p.x+(lms[j].x-p.x)*f,y:p.y+(lms[j].y-p.y)*f,z:p.z+(lms[j].z-p.z)*f}));
   }
   h.lastSize=first?size:damp(h.lastSize||size,size,dt,46);
   if(!h.reference)h.reference=h.lastSize;
   h.palmCalibration.reference=h.reference;h.reference=updatePalmCalibration(h.palmCalibration,h.lastSize,walkFrame?.span,capture,!h.held&&!h.closed&&h.measureVel.length()<1);
   // Correct small palm-size drift only during a steady, free-hand pose.
   // Larger deliberate reaches must not be absorbed into calibration.
   if(!first&&!h.held&&!h.closed&&h.measureVel.length()<.18&&Math.abs(h.lastSize/h.reference-1)<.085&&Math.hypot(h.imageVelocity.x,h.imageVelocity.y)<.12)h.reference=damp(h.reference,h.lastSize,dt,.30);
   const ratio=clamp(h.lastSize/Math.max(.003,h.reference),.60,2.15),sense=Number($('sensitivity').value);
   const arm=bodyArm(body,i,capture,sense);
   const mapped=walkFrame?mapBodyPoint(walkFrame,wrist,arm?.fresh?body.world[i===0?15:16]:null,sense):null;
   const fallbackZ=clamp(-1.12-(ratio-1)*1.55*sense,-2.70,-.53);
   const z=wristDepth(h.depth,h.lastSize,walkFrame?.span,mapped?.z,fallbackZ,capture,sense,!h.held&&h.measureVel.length()<.18,h.held?.42:.55);
   const measured=mapped?{x:mapped.x,y:mapped.y,z}:{x:clamp((.5-wrist.x)*4.5*sense,-2.25,2.25),y:clamp((.5-wrist.y)*3.65*sense-.34,-1.57,1.30),z};
   h.steerPoint={x:(.5-wrist.x)*3.5,y:(.5-wrist.y)*3.0};
   if(!h.neutral)h.neutral={...h.steerPoint};
   const before={x:h.target.x,y:h.target.y,z:h.target.z};
   const target=first?measured:adaptivePoint(before,measured,dt);updateMotionPredictor(h.predictor,measured,capture);
   if(h.held&&!first&&!overlapping)recordThrowMotion(h.motion,measured,capture);
   h.target.set(target.x,target.y,target.z);
   if(h.previousMeasured&&age<250){
    const v=V(measured.x-h.previousMeasured.x,measured.y-h.previousMeasured.y,measured.z-h.previousMeasured.z).multiplyScalar(1/dt).clampLength(0,5.5);
    if(v.length()<.13)v.set(0,0,0);
    h.measureVel.lerp(v,1-Math.exp(-dt*36));
   }else h.measureVel.set(0,0,0);
   const pinching=metrics?circlePose(null,aspect,h.pinching,world):circlePose(lms,aspect,h.pinching);h.pinching=pinching;
   const pointing=!deviceLookActive(deviceLook)&&!h.held&&!climbAnchor(climb,i,now)&&indexPose(lms,world,aspect,joystick.owner===i||joystick.candidate===i);
   // Retarget directly from the latest raw observation, not a second round of
   // smoothed landmarks; preserve the camera silhouette and metric depth.
   updateNaturalHand(h.shape,lms,world,aspect,capture);h.pointing=pointing;
   const spanForDrag=gestureFrame&&Math.abs(capture-gestureFrame.stamp)<620?Math.max(.045,gestureFrame.span):clamp(apparent*3,.055,.42);
   lookPair[i]={x:lms[8].x*aspect,y:lms[8].y,scale:spanForDrag,pointing,held:!!h.held};
   h.closed=stableGrip(h.gripState,!pointing&&(pinching||(metricGrip(world,h.closed)??grip(lms,h.closed))),now);
   if(!h.closed)h.openSeen=now;
   h.horizontal=horizontalPalm(lms,world,aspect,h.horizontal);
   // Intent and view use raw shoulder-relative coordinates. The visual
   // rig remains separate, so its smoothing cannot delay movement.
   const steerIntent=pointing;
   lookPair[i].pointing=steerIntent;h.pointing=steerIntent;
   rowPair[i]=motionHandSample(lms,world,gestureFrame,aspect,capture,rowPose(i,capture),{
    open:drivePalmOpen(lms,world,aspect),horizontal:h.horizontal,
    blocked:!!h.held||!!climbAnchor(climb,i,now)});
   h.rowSample=rowPair[i];
   const motion=!first&&age<300&&!h.closed&&!h.held&&h.previousMeasured?strokeSpeed(h.previousMeasured,measured,dt):0;
   h.stroke=damp(h.stroke,motion,dt,motion>h.stroke?22:14);
   palms[i]=clapPalm(lms,aspect,!h.closed&&!h.held&&!pointing,z);
   h.previousMeasured=measured;
   if(h.previousPoint&&age<250){
    h.imageVelocity.x=damp(h.imageVelocity.x,clamp((wrist.x-h.previousPoint.x)/dt,-3,3),dt,24);
    h.imageVelocity.y=damp(h.imageVelocity.y,clamp((wrist.y-h.previousPoint.y)/dt,-3,3),dt,24);
   }else h.imageVelocity={x:0,y:0};
   h.previousPoint={x:wrist.x,y:wrist.y};h.sampleTime=capture;h.seen=now;
  }
  if(!overlayOpen()&&!deviceLookActive(deviceLook)){
   updateIndexSteer(joystick,lookPair,capture,now,Number($('lookSensitivity').value));
  }else resetIndexSteer(joystick);
  // One controller owns both movement and jumping. Turning reserves only
  // the pointing hand; the other hand can continue propelling the avatar.
  acceptMotion('hand',rowPair,capture,now);
  const looking=joystick.owner!==null;
  if(!overlayOpen()&&!looking&&!hands.some(h=>h.held)&&$('clapEnabled').checked)clapFeedback(updateClap(clapState,palms[0],palms[1],now,aspect),now);
  else{clapState.armed=false;clapState.lastPair=null;clapState.anchor=null;}
  drawLandmarks(slots);
  if(++frameCount===1){status(trackerName+' tracking active');prompt((deviceLookActive(deviceLook)?'Turn your tablet gently to look. ':'Point one index finger and slide gently to look. ' )+'Use one or both palms for small backward strokes. Hold both hands slightly above shoulders until Ready, then lower together to jump.');}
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
  const look=deviceLookActive(deviceLook)?'Device look · on':joystick.owner!==null&&now-joystick.received<240?(joystick.owner===0?'L':'R')+' INDEX · swipe to turn':joystick.candidate!==null?'Index detected…':'Point one index finger to steer';
  $('walkStatus').textContent=climbing(climb,now)?'Climbing · virtual wall grip':!$('gestureMove').checked?'Move: off':'Move: '+(bounds.active&&walk.jump.phase==='idle'?'Bound · '+walk.speed.toFixed(1)+' m/s · '+bounds.count+' hops':motionLabel(walk,now));
  $('rangeStatus').textContent=(captureWidth()?captureWidth()+'×'+captureHeight():'Camera')+(remote?' · iPhone data only':(wideZoom?' · widest zoom':' · native view')+(isFullFrame(lastRange)?' · full-frame search':' · distance assist'));
  $('trackingLabel').textContent='Body '+joints+'/33 · Hands '+count+'/2 · '+Math.round(trackingHz)+' Hz · '+Math.round(trackingLatency)+' ms · Render '+Math.round(1000/renderBudget.ms)+' FPS';
  $('bodyStatus').textContent=(poseMode==='loading'?'Body AI loading…':poseMode==='off'?'Body AI unavailable · hand fallback':joints?'Body tracking · '+Math.round(poseLatency)+' ms': 'Show shoulders / arms')+' · '+look+(' · '+jumpHUD(now));
  $('jumpStatus').textContent='Jump · '+jumpHUD(now);
 }
 function jumpHUD(now){return walk.jump.phase==='idle'&&(!gestureFrame||now-gestureFrame.stamp>620)?'Show shoulders for jump':jumpLabel(walk,now);}
 function updatePose(landmarks,world,stamp,latency){
  if(!activeCamera)return;
  updateBody(body,landmarks,world,stamp,captureAspect());
  gestureFrame=motionFrame(landmarks,world,captureAspect(),stamp,gestureFrame);
  rawRowPose=motionPoseSamples(landmarks,world,gestureFrame,captureAspect(),stamp);
  avatarPose=fullBodyPoints(body.points.map((p,i)=>body.observed[i]?p:null),body.world,captureAspect());
  poseLatency=poseLatency?poseLatency*.82+latency*.18:latency;
  const now=performance.now(),aspect=captureAspect();
  if(!overlayOpen()){
   updateBodyMotion(bodyMotion,landmarks,stamp,now,aspect,false);
   acceptMotion('pose',rawRowPose,stamp,now);
  }else resetMotion(walk);
  // Lower-body pose supplies avatar posture only, never locomotion.
  drawLandmarks(hands.map(h=>h.observed&&performance.now()-h.seen<420?h.raw:null));
  if(now-lastLabel>170){refreshTrackingLabel(now);lastLabel=now;}
 }
 function drawLandmarks(slots){
  const time=performance.now();if(time-lastPreview<110||$('tracking').hidden)return;lastPreview=time;
  const w=Math.min(360,captureWidth()||360),h=Math.max(1,Math.round(w/captureAspect()));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  ctx.clearRect(0,0,canvas.width,canvas.height);ctx.lineWidth=1.25;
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
  camera.fov=activeCamera?98:71;camera.updateProjectionMatrix();
  renderBudget=createRenderBudget(innerWidth,innerHeight,devicePixelRatio);renderer.setPixelRatio(renderBudget.scale);
  renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.enabled=$('shadowEnabled').checked;renderer.shadowMap.needsUpdate=true;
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
   const worker=new Worker(new URL('./pose-worker.js?v=0.8.0',import.meta.url));poseWorker=worker;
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
   const armed=!!body.frame&&now-body.frame.time<300;
   const interval=poseLatency>110?90:poseLatency>65?66:48;
   if(poseBusy||now-poseLastSubmit<interval)return;
   const worker=poseWorker,generation=poseGeneration;poseBusy=true;poseStarted=poseLastSubmit=now;
   const w=Math.min(video.videoWidth||480,poseLatency>140?480:poseLatency>75||armed?640:768),h=Math.round((video.videoHeight||360)*w/(video.videoWidth||480));
   createImageBitmap(video,{resizeWidth:w,resizeHeight:h,resizeQuality:'low'}).catch(()=>createImageBitmap(video)).then(bitmap=>{
    if(!activeCamera||generation!==poseGeneration||worker!==poseWorker){bitmap.close();return;}
    worker.postMessage({type:'frame',timestamp:now,bitmap},[bitmap]);
   }).catch(e=>{if(worker===poseWorker)void poseFallback(generation,e.message);});
  }else if(poseMode==='compatibility'&&poseModel&&!legacyHandBusy&&!poseBusy&&now-poseLastSubmit>Math.max(45,poseLatency*1.35)){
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
  const worker=new Worker(new URL('./hand-worker.js?v=0.8.0',import.meta.url));handWorker=worker;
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
   activeCamera=true;mode='camera';closePose();resetIndexSteer(joystick);pointSeen=-Infinity;lastCalibrationStatus='';startPose();resetWalking();walk.count=0;rangeState=createRangeState();lastRange=legacyCaptureRegion=FULL_FRAME;frameCount=0;trackingHz=trackingLatency=0;lastHandPacket=-Infinity;lastLabel=0;manualGrip=false;clapState=createClapState();clapUntil=0;handIdentity=createHandIdentity();
   for(const h of hands){release(h,false);h.seen=-Infinity;h.observed=false;h.reference=0;h.lastSize=0;h.raw=null;h.rawWorld=null;h.posePoints=null;h.shape=createNaturalHand();h.depth=createWristDepth();h.neutral=null;h.steerPoint=null;h.elbowLocal=null;h.shoulderLocal=null;h.armUpper=h.armLower=null;h.depthFactor=1;h.previousPoint=null;h.imageVelocity={x:0,y:0};h.previousMeasured=null;h.sampleTime=-Infinity;h.measureVel.set(0,0,0);h.openSeen=-Infinity;h.init=false;h.stroke=0;clearGrip(h);}
   cameraQuality(true);$('walkStatus').hidden=false;$('travelControl').hidden=false;$('jumpStatus').hidden=false;$('clapCount').hidden=!$('clapEnabled').checked;$('clapCount').textContent='Claps: 0';
   $('cameraBtn').textContent='Stop camera';$('calibrateBtn').disabled=false;$('intro').hidden=true;started=true;status('Motion AI · finding body & hands');prompt('Keep your hands and shoulders visible. Point one index finger and slide gently to turn.');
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
  for(const h of hands){release(h,false);clearGrip(h);h.seen=-Infinity;h.observed=false;h.raw=null;h.rawWorld=null;h.posePoints=null;h.shape=createNaturalHand();h.depth=createWristDepth();h.neutral=null;h.steerPoint=null;h.elbowLocal=null;h.shoulderLocal=null;h.armUpper=h.armLower=null;h.depthFactor=1;h.previousPoint=null;h.imageVelocity={x:0,y:0};h.previousMeasured=null;h.valid=false;h.reference=0;h.init=false;h.fingerWorld=null;h.rigState=createStableArm(APE_ARM_LENGTHS);h.predictor=createMotionPredictor();h.palmCalibration={};h.pinching=false;h.stroke=0;h.measureVel.set(0,0,0);}manualGrip=false;
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}video.srcObject=null;
  if(handsModel){const old=handsModel;handsModel=null;Promise.resolve(old.close()).catch(()=>{});}
  resetIndexSteer(joystick);pointSeen=-Infinity;resetWalking();$('walkStatus').hidden=true;$('travelControl').hidden=true;$('jumpStatus').hidden=true;cameraQuality(false);$('clapCount').hidden=true;$('clapCount').classList.remove('clap-active');
  $('tracking').hidden=true;$('cameraBtn').textContent='Enable camera';$('calibrateBtn').disabled=true;resetIndexSteer(joystick);pointSeen=-Infinity;
 }
 function pauseRemote(message){
  if(!remote)return;
  remotePaused=true;remoteLast=-Infinity;
  resetIndexSteer(joystick);pointSeen=-Infinity;resetWalking();body=createBodyState();handIdentity=createHandIdentity();clapState=createClapState();clapUntil=0;
  for(const h of hands){release(h,false);clearGrip(h);h.seen=-Infinity;h.observed=false;h.raw=null;h.rawWorld=null;h.posePoints=null;h.shape=createNaturalHand();h.depth=createWristDepth();h.reference=0;h.previousPoint=null;h.previousMeasured=null;h.neutral=null;h.steerPoint=null;h.measureVel.set(0,0,0);h.armUpper=h.armLower=null;h.shoulderLocal=h.elbowLocal=null;h.init=false;h.fingerWorld=null;h.rigState=createStableArm(APE_ARM_LENGTHS);h.predictor=createMotionPredictor();h.palmCalibration={};h.pinching=false;}
  player.vel.set(0,0,0);drawLandmarks([null,null]);status(message);prompt('Motion paused. Keep the iPhone tracker open.');
 }
 function startRemote(){
  activeCamera=true;remote=true;remotePaused=true;remoteLast=-Infinity;remoteSeq={};mode='camera';started=true;
  trackerName='iPhone AI';poseMode='remote';frameCount=0;trackingHz=trackingLatency=0;lastHandPacket=-Infinity;lastLabel=0;poseLatency=0;lastRange=FULL_FRAME;manualGrip=false;
  $('intro').hidden=true;$('pairPanel').hidden=true;$('tracking').hidden=false;
  $('tracking').classList.add('compact');$('previewSize').textContent='Larger';$('previewSize').setAttribute('aria-pressed','true');$('trackingTitle').textContent='Motion preview';$('cameraFrame').classList.add('remote-preview');$('cameraFrame').style.aspectRatio='4 / 3';
  $('pairBtn').textContent='Disconnect phone';$('cameraBtn').textContent='Stop tracker';$('calibrateBtn').disabled=false;$('walkStatus').hidden=false;$('travelControl').hidden=false;$('jumpStatus').hidden=false;
  $('clapCount').hidden=!$('clapEnabled').checked;$('clapCount').textContent='Claps: 0';walk.count=0;cameraQuality(true);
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
 function displayAngle(){
  const angle=window.screen?.orientation?.angle;
  return Number.isFinite(angle)?angle:(Number.isFinite(window.orientation)?window.orientation:0);
 }
 function lookUI(){
  const ready=deviceLookActive(deviceLook);
  $('deviceLookBtn').setAttribute('aria-pressed',String(deviceLook.enabled));
  $('deviceLookBtn').textContent=lookPending?'Motion permission…':ready?'Device look: on':deviceLook.enabled?'Waiting for motion…':'Device look';
  $('recenterLookBtn').hidden=!ready;
 }
 function stopDeviceLook(message='Device look off. Index steering is available.'){
  ++lookRequest;lookPending=false;clearTimeout(lookTimeout);lookTimeout=null;
  window.removeEventListener('deviceorientation',onDeviceOrientation);
  enableDeviceLook(deviceLook,false,player);resetIndexSteer(joystick);lookUI();
  if(message)prompt(message);
 }
 function onDeviceOrientation(event){
  if(document.hidden||!started)return;
  const wasReady=deviceLookActive(deviceLook);
  if(!updateDeviceLook(deviceLook,event,performance.now(),displayAngle(),player))return;
  if(overlayOpen())recenterDeviceLook(deviceLook,player);
  if(!wasReady){
   clearTimeout(lookTimeout);lookTimeout=null;resetIndexSteer(joystick);lookUI();
   prompt('Device look on. Gently turn or tilt your tablet to look around. Recenter at any time.');
  }
 }
 async function toggleDeviceLook(){
  if(deviceLook.enabled||lookPending){stopDeviceLook();return;}
  const Orientation=window.DeviceOrientationEvent;
  if(!Orientation){prompt('Motion sensors are unavailable here. Use index steering instead.');return;}
  const request=++lookRequest;
  lookPending=true;lookUI();
  try{
   // On iPad Safari the permission request must start directly inside a tap.
   if(typeof Orientation.requestPermission==='function'){
    const result=await Orientation.requestPermission();
    if(request!==lookRequest)return;
    if(result!=='granted'){stopDeviceLook('Motion permission was not granted. Index steering is still available.');return;}
   }
   if(request!==lookRequest)return;
   lookPending=false;enableDeviceLook(deviceLook,true,player);lookUI();
   window.addEventListener('deviceorientation',onDeviceOrientation,{passive:true});
   prompt('Hold the tablet comfortably and wait for motion calibration.');
   lookTimeout=setTimeout(()=>{if(deviceLook.enabled&&!deviceLook.ready)stopDeviceLook('No motion sensor data received. Use index steering or try Device look again.');},4000);
  }catch{if(request===lookRequest)stopDeviceLook('Motion access is unavailable. Index steering remains available.');}
 }
 $('deviceLookBtn').onclick=toggleDeviceLook;
 $('recenterLookBtn').onclick=()=>{recenterDeviceLook(deviceLook,player);prompt('Device look recentered.');};
 const reanchorDeviceLook=()=>{if(deviceLook.enabled)invalidateDeviceLook(deviceLook,player);};
 window.addEventListener('orientationchange',reanchorDeviceLook);
 window.screen?.orientation?.addEventListener?.('change',reanchorDeviceLook);

 $('cameraBtn').onclick=()=>{if(activeCamera){stopCamera();status('Keyboard / touch mode');prompt('Camera is off. Press F to grab.');}else enableCamera();};
 $('previewSize').onclick=()=>{
  const small=$('tracking').classList.toggle('compact');$('previewSize').textContent=small?'Larger':'Smaller';$('previewSize').setAttribute('aria-pressed',String(small));
 };
 $('calibrateBtn').onclick=calibrate;$('helpBtn').onclick=()=>{$('help').hidden=false;keys.clear();resetWalking();resetIndexSteer(joystick);pointSeen=-Infinity;};$('closeHelp').onclick=()=>{$('help').hidden=true;};
 $('mirrorEnabled').onchange=()=>{if($('mirrorEnabled').checked)void setupMirror();};
 $('shadowEnabled').onchange=()=>{renderer.shadowMap.enabled=$('shadowEnabled').checked;renderer.shadowMap.needsUpdate=true;};
 $('viewBtn').onclick=()=>{fullView=!fullView;$('viewBtn').textContent=fullView?'First-person view':'Avatar preview';for(const h of hands){release(h,false);h.init=false;h.fingerWorld=null;h.rigState=createStableArm(APE_ARM_LENGTHS);h.predictor=createMotionPredictor();h.palmCalibration={};h.pinching=false;}};
 $('interactBtn').onclick=()=>{if(!started||overlayOpen())return;const d=p=>player.pos.distanceTo(V(p.x,player.pos.y,p.z));if(Math.min(d(switchPoint),d(lightSwitchPoint))<3){if(d(lightSwitchPoint)<d(switchPoint))toggleLights();else toggleDoor();}else prompt('Move near an interaction button.');};
 $('gestureMove').onchange=()=>{resetMotion(walk);cancelBoundDrive(bounds,walk);};
 $('strideScale').oninput=()=>{$('travelValue').textContent=Number($('strideScale').value).toFixed(1)+'×';cancelBoundDrive(bounds,walk);};
 $('strideScale').onkeydown=e=>e.stopPropagation();$('touchJump').onclick=()=>{jumpRequested=true;};
 $('clapEnabled').onchange=()=>{clapState.armed=false;clapState.lastPair=null;clapState.anchor=null;$('clapCount').hidden=!activeCamera||!$('clapEnabled').checked;};
 $('resetBtn').onclick=()=>{
  for(const h of hands){release(h,false);h.init=false;h.fingerWorld=null;h.rigState=createStableArm(APE_ARM_LENGTHS);h.predictor=createMotionPredictor();h.palmCalibration={};h.pinching=false;}manualGrip=false;doorOpen=false;displayedBody=null;resetClimb(climb);if(!lightsOn)toggleLights();
  for(const o of objects){o.body.position.set(o.start.x,o.start.y,o.start.z);o.body.quaternion.set(0,0,0,1);o.body.velocity.set(0,0,0);o.body.angularVelocity.set(0,0,0);o.body.aabbNeedsUpdate=true;o.body.wakeUp();}
  player.pos.set(10.5,0,7.5);player.vel.set(0,0,0);player.vy=0;player.grounded=true;player.yaw=0;player.pitch=-.20;recenterDeviceLook(deviceLook,player);resetIndexSteer(joystick);pointSeen=-Infinity;resetWalking();walk.count=0;clapState=createClapState();clapUntil=0;$('clapCount').textContent='Claps: 0';prompt('Room reset.');
 };
 function toggleManual(){
  if(mode==='camera'||!started||overlayOpen())return;
  const h=hands[1];if(h.held){release(h,true);manualGrip=false;prompt('Item released.');}else{const ob=rayObject()||nearest(h);if(ob){grab(h,ob);manualGrip=true;prompt('Holding '+ob.name+' — press F to release.');}else prompt('Move closer and aim at a movable object.');}
 }
 $('touchGrab').onclick=toggleManual;
 addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyW','KeyA','KeyS','KeyD','KeyF','KeyE'].includes(e.code)&&!overlayOpen()){e.preventDefault();keys.add(e.code);if(e.code==='KeyF'&&!e.repeat)toggleManual();if(e.code==='KeyE'&&!e.repeat)$('interactBtn').click();}});
 addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());
 document.querySelectorAll('[data-key]').forEach(b=>{const key=b.dataset.key;b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(key);});for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>keys.delete(key));});
 addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderBudget=createRenderBudget(innerWidth,innerHeight,devicePixelRatio);renderer.setPixelRatio(renderBudget.scale);renderer.setSize(innerWidth,innerHeight);});
 document.addEventListener('visibilitychange',()=>{reanchorDeviceLook();if(document.hidden&&remote)cancelPair();});
 addEventListener('pagehide',()=>{stopDeviceLook('');pairLink?.close();activeCamera=false;closeHandWorker();closePose();resetIndexSteer(joystick);if(stream)stream.getTracks().forEach(t=>t.stop());});
 function toggleDoor(){doorOpen=!doorOpen;prompt(doorOpen?'Door opening.':'Door closing.');}
 function toggleLights(){lightsOn=!lightsOn;key.intensity=lightsOn?1.65:.36;emissive.emissiveIntensity=lightsOn?1.25:.17;lightMat.color.setHex(lightsOn?0x82c6d2:0x536c74);prompt(lightsOn?'Ceiling lights on.':'Ceiling lights dimmed.');}
 function updateDoor(dt){
  const target=doorOpen?5.86:3.8,old=door.position.x;
  let x=old+clamp(target-old,-dt*1.8,dt*1.8);
  if(!doorOpen&&Math.abs(player.pos.z+1.8)<.50&&Math.abs(player.pos.x-x)<1.28)x=old;
  door.position.x=x;const data=door.userData;data.physicsBody.position.x=x;data.physicsBody.aabbNeedsUpdate=true;data.walkBlock.x=x;
  Object.assign(data.contactBox,boxBounds(door.position,V(.96,1.25,.09)));buttonMat.color.setHex(doorOpen?0x64bd89:0xe5a45c);button.position.z=buttonState.down?1.79:1.805;
 }
 function canMove(x,z){return !obstacles.some(o=>player.pos.y<o.top-.12&&Math.abs(x-o.x)<o.w/2+.32&&Math.abs(z-o.z)<o.d/2+.32);}
 function updatePlayer(dt,now){
  if(!started||overlayOpen()){if(deviceLook.enabled)recenterDeviceLook(deviceLook,player);player.vel.multiplyScalar(Math.exp(-dt*8));resetMotion(walk);resetBoundDrive(bounds,walk.serial);wallMomentum.set(0,0,0);floorReady=floorContact=0;floorBlend=floorStanceWeight(floorBlend,false,dt);return;}
  const key=(...a)=>a.some(k=>keys.has(k)),forward=(key('KeyW','ArrowUp')?1:0)-(key('KeyS','ArrowDown')?1:0),side=(key('KeyD','ArrowRight')?1:0)-(key('KeyA','ArrowLeft')?1:0);
  // Tablet orientation and finger steering are exclusive; both hands are free in device mode.
  const motionLook=consumeDeviceLook(deviceLook,dt,player);
  const look=motionLook.active?motionLook:activeCamera?consumeIndexSteer(joystick,now,dt):{yaw:0,pitch:0};
  const steering=!motionLook.active&&activeCamera&&joystick.owner!==null;
  $('crosshair').classList.toggle('dragging',steering);$('joyHud').hidden=!steering;
  if(steering){$('joyLabel').textContent=(joystick.owner===0?'LEFT':'RIGHT')+' INDEX';$('joyDot').style.transform='translate('+(-clamp(joystick.dx/.45,-1,1)*26)+'px,'+(clamp(joystick.dy/.55,-1,1)*26)+'px)';}
  player.yaw+=look.yaw;player.pitch=clamp(player.pitch+look.pitch,-1.53,1.30);
  const facing=player.yaw,dir=V(Math.sin(facing)*-forward+Math.cos(facing)*side,0,-Math.cos(facing)*forward-Math.sin(facing)*side);
  if(dir.lengthSq()>0)dir.normalize().multiplyScalar(3.2);
  // A short virtual bound is ordinary locomotion, not the explicit jump.
  // Each measured palm stroke can launch one low arc in the facing direction.
  const crouch=activeCamera?crouchAmount(bodyMotion,now):0;bodyCrouch=crouch;
  const onWall=activeCamera&&climbing(climb,now);
  const canJump=player.grounded&&!onWall,detectedJump=activeCamera?consumeMotionJump(walk,now,canJump):0;
  const bigJump=canJump&&(key('Space')||jumpRequested||detectedJump);
  const hop=stepBoundDrive(bounds,walk,now,dt,{grounded:player.grounded,enabled:activeCamera&&!onWall&&!bigJump&&$('gestureMove').checked,heading:facing});
  if(hop.lift>0){player.vy=hop.lift;player.grounded=false;}
  if(onWall||!$('gestureMove').checked){cancelBoundDrive(bounds,walk);wallMomentum.set(0,0,0);}
  if(now-lastHandPacket>350)wallMomentum.set(0,0,0);
  if(onWall){dir.set(0,0,0);player.vel.set(0,0,0);}
  dir.clampLength(0,3.2);
  player.vel.lerp(dir,1-Math.exp(-dt*(activeCamera?38:9)));
  const motion=player.vel.clone().multiplyScalar(dt);
  // Once launched, keep its horizontal heading. Turning the camera changes
  // the direction of the next push, not the current airborne trajectory.
  motion.add(V(-Math.sin(hop.heading)*hop.distance,0,-Math.cos(hop.heading)*hop.distance));
  motion.addScaledVector(wallMomentum,dt);wallMomentum.multiplyScalar(Math.exp(-dt*3.8));
  motion.clampLength(0,10*dt);bodyWalking=!bounds.active&&motion.lengthSq()>.00012;if(bodyWalking)gaitPhase+=dt*9;
  const oldX=player.pos.x,oldZ=player.pos.z,nx=clamp(oldX+motion.x,-14.55,14.55),nz=clamp(oldZ+motion.z,-14.55,14.55);
  if(canMove(nx,player.pos.z))player.pos.x=nx;else {player.vel.x=0;wallMomentum.x=0;}
  if(canMove(player.pos.x,nz))player.pos.z=nz;else {player.vel.z=0;wallMomentum.z=0;}
  // Stop horizontal propulsion when a wall blocks the arc, but let the
  // existing low hop land naturally.
  if(hop.distance>.006&&Math.hypot(player.pos.x-oldX,player.pos.z-oldZ)<hop.distance*.12)cancelBoundDrive(bounds,walk);
  if(bigJump){
   player.vy=detectedJump||4.5;player.grounded=false;
   if(detectedJump)lastGestureJump=now;
   markVirtualJump(walk,now);resetBoundDrive(bounds,walk.serial);
  }
  jumpRequested=false;const prevY=player.pos.y;
  if(onWall){player.vy=0;player.pos.y+=consumeClimb(climb,now,dt,Math.max(0,3.00-player.pos.y));}
  else{player.vy-=9.8*dt;player.pos.y+=player.vy*dt;}
  let ground=0;for(const o of obstacles)if(Math.abs(player.pos.x-o.x)<o.w/2&&Math.abs(player.pos.z-o.z)<o.d/2&&prevY>=o.top-.1)ground=Math.max(ground,o.top);
  if(player.pos.y<=ground){player.pos.y=ground;player.vy=0;player.grounded=true;}else player.grounded=false;
  const floorEnabled=activeCamera&&(player.grounded||bounds.active&&!bounds.cancelled&&bounds.elapsed<.13)&&!onWall&&$('gestureMove').checked&&$('groundPush').checked;
  const readyNow=floorEnabled?walk.readyMask:0;
  if(readyNow){floorReady=readyNow;floorSeen=now;}else if(!floorEnabled||now-floorSeen>115)floorReady=0;
  floorContact=floorEnabled?contactMask(walk,now):0;
  floorBlend=floorStanceWeight(floorBlend,!!floorReady,dt);
  const eyeTarget=APE_EYE_HEIGHT-.21*crouch;
  eyeHeight=damp(eyeHeight,eyeTarget,dt,7);
  const leanTarget=V(); // Never move the view with noisy body landmarks.
  const testLean=leanTarget.clone().applyAxisAngle(UP,player.yaw);if(!canMove(player.pos.x+testLean.x,player.pos.z+testLean.z))leanTarget.set(0,0,0);
  leanOffset.lerp(leanTarget,1-Math.exp(-dt*9));
  avatarOrigin.copy(player.pos).add(V(0,eyeHeight,0)).add(leanOffset.clone().applyAxisAngle(UP,player.yaw));bodyOrigin.copy(avatarOrigin);bodyQ.setFromAxisAngle(UP,player.yaw);
  avatarQ.copy(bodyQ);
  if(fullView){
   const offset=V(0,1.55,4.4).applyAxisAngle(UP,player.yaw);
   camera.position.copy(avatarOrigin).add(offset);
   camera.position.x=clamp(camera.position.x,-14.65,14.65);camera.position.z=clamp(camera.position.z,-14.65,14.65);
   camera.lookAt(avatarOrigin.clone().add(V(0,-.65,0)));
  }else{
   camera.position.copy(avatarOrigin).add(activeCamera?V(0,.015,-.035).applyQuaternion(bodyQ):V());
   camera.rotation.set(player.pitch,player.yaw,0,'YXZ');
  }
  camera.updateMatrixWorld();
 }
 function fallbackPoints(h){
  const out=[V(0,0,0)];const close=h===hands[1]&&manualGrip;
  const thumb=h.side===1?-.035:.035;
  out.push(V(thumb,.025,.005),V(thumb*1.48,.045,.006),V(thumb*1.60,.062,close?.035:0),V(thumb*1.38,.082,close?.041:0));
  for(let i=0;i<4;i++){
   const x=(i-1.5)*.024*(h.side===1?1:-1),baseY=[.081,.091,.084,.067][i],length=[.077,.093,.084,.065][i];
   out.push(V(x,baseY,0),V(x,baseY+length*.40,close?.012:0),V(x,baseY+length*(close?.47:.75),close?.038:0),V(x,baseY+length*(close?.12:1),close?.052:0));
  }
  return out;
 }
 function floorSurfaceAt(x,z){
  let height=0;
  for(const o of obstacles)if(o.top<=player.pos.y+.08&&Math.abs(x-o.x)<o.w/2&&Math.abs(z-o.z)<o.d/2)height=Math.max(height,o.top);
  return height;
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
  if(!activeCamera)h.target.set(h.side*(h.held?.25:.49),h.held?-.34:-.55,h.held?-1.70:-1.57);
  let renderTarget=activeCamera?restingHandTarget(h.side,h.target,age,tracked):h.target;
  if(activeCamera&&arm&&!fresh&&!h.held)renderTarget=restingHandTarget(h.side,arm.wrist,now-arm.time,true);
  if(bodyFresh&&!fresh&&!h.held)renderTarget=arm.wrist;
  if(activeCamera&&h.held&&tracked&&!fresh)renderTarget=h.target;
  if(activeCamera&&fresh&&age<130){
   renderTarget=predictMotion(h.predictor,h.target,now,h.held?.025:.038);
  }
  const attach=upperFrame.shoulders[h.i],shoulderTarget=V(attach.x,attach.y,attach.z);
  const dirs=arm&&now-arm.time<410?continuousDirections(arm.triangle,arm.imageTriangle):null;
  const poseWeight=dirs?clamp(1-Math.max(0,now-arm.time-100)/310,0,1):0;
  const goal=trackedArmGoal(shoulderTarget,renderTarget,arm?.shoulder,dirs,poseWeight,h.side,APE_ARM_LENGTHS);
  if(activeCamera&&!tracked&&!bodyFresh){goal.target=shoulderTarget.clone().add(V(h.side*.11,-.30,-.57));goal.upper=null;}
  h.shoulderLocal=shoulderTarget;
  let anchor=climbAnchor(climb,h.i,now);
  const shoulderWorld=shoulderTarget.clone().applyQuaternion(bodyQ).add(bodyOrigin);
  if(anchor&&shoulderWorld.distanceTo(V(anchor.x,anchor.y,anchor.z))>1.15){releaseClimb(climb,h.i,true);anchor=null;}
  if(anchor)goal.target=V(anchor.x,anchor.y,anchor.z).sub(bodyOrigin).applyQuaternion(bodyQ.clone().invert());
  const requested=!!(floorContact&(1<<h.i))&&!h.held&&!anchor&&joystick.owner!==h.i;
  const floorDesired=shoulderTarget.clone().add(V(clamp(goal.target.x-shoulderTarget.x,-.20,.20),0,clamp(goal.target.z-shoulderTarget.z,-.72,-.48))).applyQuaternion(bodyQ).add(bodyOrigin);
  const surfaceY=floorSurfaceAt(floorDesired.x,floorDesired.z);
  // Once planted, stay on the same virtual point as the body glides past.
  // Release naturally at the reach limit, never teleport the planted hand.
  const planted=updateStrokePlant(h.plantState,walk.hands[h.i].contact,shoulderWorld,floorDesired,surfaceY,requested,APE_ARM_LENGTHS.upper+APE_ARM_LENGTHS.lower-.008);
  h.floorAnchor=planted;
  const planting=!!planted;
  h.floorWeight=floorStanceWeight(h.floorWeight,planting,dt);
  if(planting&&!anchor){
   const localFloor=V(planted.x,planted.y,planted.z).sub(bodyOrigin).applyQuaternion(bodyQ.clone().invert());
   goal.target=V(goal.target.x,goal.target.y,goal.target.z).lerp(localFloor,h.floorWeight);
   if(h.floorWeight>.65)goal.upper=V(h.side*.18,-.55,-.55);
  }
  const lockFloor=planting&&h.floorWeight>.82;
  if(lockFloor)goal.target=V(planted.x,planted.y,planted.z).sub(bodyOrigin).applyQuaternion(bodyQ.clone().invert());
  const next=smoothArmWrist(h.rigState,shoulderTarget,goal.target,dt,!!anchor||lockFloor);
  h.lastLocal.copy(h.local);h.local.copy(next);
  const center=h.local.clone().applyQuaternion(bodyQ).add(bodyOrigin);
  center.set(clamp(center.x,-15.12,15.12),clamp(center.y,h.floorWeight>.60?.035:.08,4.77),clamp(center.z,-15.12,15.12));
  const boxes=contactBoxes(h.held),motionStart=h.init?h.world:center;
  const result=moveContact(motionStart,center,h.floorWeight>.60?.035:.076,boxes);
  center.copy(result.point);applyContacts(result.contacts,dt,started&&!overlayOpen()&&(!activeCamera||fresh)&&!h.closed);
  h.contact=result.contacts.length>0;
  if(activeCamera&&fresh&&started&&!overlayOpen()&&$('gestureMove').checked&&!h.closed&&!h.pinching&&!h.pointing&&!h.held&&!anchor&&h.contact&&!requested&&walk.jump.phase==='idle'){
   const push=virtualWallPush(h.wallPush,result.contacts,h.measureVel.clone().applyQuaternion(bodyQ),h.sampleTime,now,Number($('strideScale').value));
   if(push){wallMomentum.add(V(push.x,0,push.z)).clampLength(0,7);cancelBoundDrive(bounds,walk);}
  }
  const wristLocal=center.clone().sub(bodyOrigin).applyQuaternion(bodyQ.clone().invert());
  const solved=solveStableArm(h.rigState,shoulderTarget,wristLocal,goal.upper,dt,h.side);
  center.copy(V(solved.wrist.x,solved.wrist.y,solved.wrist.z).applyQuaternion(bodyQ).add(bodyOrigin));
  h.lastWorld.copy(h.world);h.world.copy(center);
  h.floorMark.visible=planting&&h.floorWeight>.70&&Math.abs(center.y-surfaceY-.035)<.055;
  if(h.floorMark.visible)h.floorMark.position.set(center.x,surfaceY+.003,center.z-.035);
  if(h.init){const velocity=h.world.clone().sub(h.lastWorld).divideScalar(Math.max(dt,.006)).clampLength(0,9);h.vel.lerp(velocity,.32);}else h.vel.set(0,0,0);
  let desired=null;
  if(h.ambiguous&&tracked&&h.posePoints)desired=h.posePoints.map(p=>p.clone());
  if(tracked&&!desired){const fused=sampleNaturalHand(h.shape,now);if(fused)desired=fused.map(p=>V(p.x,p.y,p.z));}
  if(!desired)desired=fallbackPoints(h).map(p=>p.applyAxisAngle(V(1,0,0),-1.85));
  // Natural hand core already smooths bone directions without shortening
  // them; do not interpolate independent world-space joints a second time.
  h.posePoints=desired;
  let points=h.posePoints.map(p=>p.clone().multiplyScalar(1.19));
  // Rotate the whole hand toward the virtual floor, preserving every bone.
  if(h.floorWeight>.01){
   const n=points[5].clone().sub(points[17]).cross(points[9].clone().sub(points[0])).normalize();
   if(n.lengthSq()>.01){const q=new THREE.Quaternion().setFromUnitVectors(n,UP.clone().multiplyScalar(n.y<0?-1:1));const rotation=new THREE.Quaternion().slerp(q,h.floorWeight);points=points.map(p=>p.clone().applyQuaternion(rotation));}
  }
  // Determine 3D palm orientation from the finger basis, using a stable camera-relative frame.
  const across=points[5].clone().sub(points[17]).normalize(),up=points[9].clone().sub(points[0]).normalize(),normal=across.clone().cross(up).normalize();
  if(normal.lengthSq()>.01){const y=normal.clone().cross(across).normalize(),m=new THREE.Matrix4().makeBasis(across,y,normal);const q=new THREE.Quaternion().setFromRotationMatrix(m).premultiply(avatarQ);if(h.init&&h.floorWeight<.75)h.palmQ.slerp(q,1-Math.exp(-dt*38));else h.palmQ.copy(q);}
  const wp=points.map(p=>p.clone().applyQuaternion(avatarQ).add(center));
  // Keep the rendered finger skeleton intact. Fingertip collision can push
  // objects and operate buttons without bending or stretching the hand.
  const near=boxes.filter(b=>distanceToBox(center,b)<.32);
  if(near.length&&h.fingerWorld)for(const chain of chains){
   const tip=chain.at(-1),attempt=moveContact(h.fingerWorld[tip],wp[tip],.013,near);
   if(attempt.contacts.length){applyContacts(attempt.contacts,dt,started&&!overlayOpen()&&(!activeCamera||fresh)&&!h.closed);h.contact=true;}
  }
  h.fingerWorld=wp;
  h.palm.position.copy(wp[0]).lerp(wp[9],.52);h.palm.quaternion.copy(h.palmQ);
  h.palm.scale.set(clamp(wp[5].distanceTo(wp[17])*.71,.045,.110),clamp(wp[0].distanceTo(wp[9])*.73,.048,.105),.037);
  // Highlight the clutch, not the arm attachment.
  const viewClutch=activeCamera&&joystick.owner===h.i&&now-joystick.received<300;
  wp.forEach((p,i)=>{const m=h.dots[i];m.position.copy(p);m.updateMatrix();h.digitDots.setMatrixAt(i,m.matrix);});
  fingerSegments.forEach(([a,b],i)=>{const m=h.bones[i];tube(m,wp[a],wp[b],b%4===0?.015:.019);m.updateMatrix();h.digitBones.setMatrixAt(i,m.matrix);});
  h.digitDots.instanceMatrix.needsUpdate=h.digitBones.instanceMatrix.needsUpdate=true;
  // The exact same solved wrist, elbow and shoulder drive both arm segments.
  const wrist=wp[0],shoulder=shoulderWorld;h.elbowLocal=V(solved.elbow.x,solved.elbow.y,solved.elbow.z);
  const elbow=h.elbowLocal.clone().applyQuaternion(bodyQ).add(bodyOrigin);
  tube(h.upperArm,shoulder,elbow,.102);tube(h.forearm,elbow,wrist,.074);
  h.joints[0].position.copy(elbow);h.joints[1].position.copy(wrist);
  if(activeCamera&&fresh&&started&&!overlayOpen()){
   const grabbedWall=updateClimb(climb,h.i,{fresh,closed:h.closed&&!h.pinching,held:!!h.held,world:h.world,localY:h.previousMeasured?.y,stamp:h.sampleTime},climbHolds.concat(roomWallHolds(h.world),virtualWallHolds(h.world,staticBounds)),now);
   if(grabbedWall){prompt('Virtual wall hold — make a small downward wrist motion.');resetIndexSteer(joystick);}
   if(h.closed&&!h.held&&!climbAnchor(climb,h.i,now)&&(!h.lastClosed||now-(h.lastGrabTry||0)>180)){h.lastGrabTry=now;const o=nearest(h);if(o){grab(h,o);prompt(o.support?'Holding with both hands.':'Holding '+o.name+' — open to release.');}}
   if(!h.closed&&h.lastClosed&&h.held){const o=h.held;release(h,true);prompt(o.holder?'Passed to other hand.':'Item released.');}
  }
  if(!activeCamera||overlayOpen()||!tracked)releaseClimb(climb,h.i,!!h.closed);
  if(fresh||!activeCamera)h.lastClosed=h.closed;h.init=true;
  const el=$(h.i===0?'leftStatus':'rightStatus'),label=(h.i===0?'L':'R')+' · '+(h.held?(h.held.support?'Two-hand · ':'')+oName(h.held):climbAnchor(climb,h.i,now)?'Wall grip':h.floorMark.visible?'Floor push':h.contact?'Contact':viewClutch?'View drag':tracked?(fresh?(h.closed?'Closed':'Open'):'Recovering'):bodyFresh?'Arm tracked · estimated hand':activeCamera?'Resting · untracked':'Manual');if(el.textContent!==label)el.textContent=label;el.className=h.held?'holding':viewClutch?'view-drag':tracked||bodyFresh?'live':'';
 }
 const oName=o=>o.name;
 let prev=performance.now(),tick=0;
 camera.position.set(10.5,APE_EYE_HEIGHT,7.5);camera.rotation.x=-.20;

 function frame(now){
  requestAnimationFrame(frame);const elapsed=now-prev,dt=Math.min(.075,elapsed/1000||1/60);prev=now;
  if(stepRenderBudget(renderBudget,elapsed,now))renderer.setPixelRatio(renderBudget.scale);
  if(remote&&!remotePaused&&now-remoteLast>600)pauseRemote('Motion data paused · waiting for iPhone');
  updatePlayer(dt,now);updateDoor(dt);pushedThisFrame.clear();drawFullBody(now,dt);
  looseBounds=objects.map(propBounds);
  hands.forEach(h=>drawHand(h,dt,now));
  for(const o of objects)if(o.holder)moveHeld(o,dt);
  const fingertipDistance=Math.min(...hands.filter(h=>h.observed&&now-h.seen<220&&!h.held&&!h.closed&&joystick.owner!==h.i&&h.fingerWorld).map(h=>h.fingerWorld[8].distanceTo(switchPoint)));
  if(updatePress(buttonState,fingertipDistance,now,started&&activeCamera&&!overlayOpen())){toggleDoor();resetIndexSteer(joystick);}
  const lightDistance=Math.min(...hands.filter(h=>h.observed&&now-h.seen<220&&!h.held&&!h.closed&&joystick.owner!==h.i&&h.fingerWorld).map(h=>h.fingerWorld[8].distanceTo(lightSwitchPoint)));
  if(updatePress(lightState,lightDistance,now,started&&activeCamera&&!overlayOpen())){toggleLights();resetIndexSteer(joystick);}
  lightButton.position.z=lightState.down?1.79:1.805;
  if(mirror){mirror.visible=$('mirrorEnabled').checked;mirrorFallback.visible=!mirror.visible;}
  world.step(1/60,dt,4);
  for(const o of objects){o.mesh.position.copy(o.body.position);o.mesh.quaternion.copy(o.body.quaternion);}
  ++tick;if(activeCamera&&tick%20===0)refreshTrackingLabel(now);
  if(renderer.shadowMap.enabled&&tick%10===0)renderer.shadowMap.needsUpdate=true;
  if(now>clapUntil&&$('clapCount').classList.contains('clap-active'))$('clapCount').classList.remove('clap-active');
  renderer.render(scene,camera);
 }
 status('Ready');requestAnimationFrame(frame);
}
