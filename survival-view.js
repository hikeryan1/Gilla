// Original angular maintenance automaton. All constructed geometry, no
// borrowed characters or assets. Capture is represented by a round-end UI.
export function createWardenView(T,scene){
 const root=new T.Group();root.name='The Warden';scene.add(root);
 const mat=(color,roughness=.8,metalness=0,emissive=0,intensity=0)=>new T.MeshStandardMaterial({color,roughness,metalness,emissive,emissiveIntensity:intensity});
 const fabric=mat(0x202b2b,.95),shell=mat(0x344345,.46,.35),edge=mat(0x657371,.55,.3),mask=mat(0xa7b1ab,.6,.12),dark=mat(0x101718,.82),light=mat(0xc79a4b,.35,.05,0xf3a83a,2.1);
 const mk=(geo,m,p,x,y,z)=>{const mesh=new T.Mesh(geo,m);mesh.position.set(x,y,z);p.add(mesh);return mesh;};
 const box=(p,w,h,d,x,y,z,m)=>mk(new T.BoxGeometry(w,h,d),m,p,x,y,z);
 const ell=(p,r,sx,sy,sz,x,y,z,m)=>{const a=mk(new T.SphereGeometry(r,14,10),m,p,x,y,z);a.scale.set(sx,sy,sz);return a;};
 const cap=(p,r,len,x,y,z,m)=>mk(new T.CapsuleGeometry(r,len,4,10),m,p,x,y,z);
 const group=(p,x,y,z)=>{const q=new T.Group();q.position.set(x,y,z);p.add(q);return q;};
 const body=group(root,0,1.25,0);
 // Tall narrow torso, layered service armor and a suspended coat silhouette.
 const torso=ell(body,.46,.87,1.16,.57,0,.39,0,shell);torso.rotation.x=.10;
 const waist=ell(body,.31,.87,.86,.74,0,.03,0,fabric);
 box(body,.38,.28,.35,0,.00,0,dark);
 for(const s of [-1,1]){
  const rib=box(body,.19,.48,.09,s*.18,.36,-.24,edge);rib.rotation.z=s*.11;
  const strap=box(body,.06,.62,.08,s*.17,.36,-.29,fabric);strap.rotation.z=s*.1;
  box(body,.19,.36,.17,s*.14,-.18,.06,fabric).rotation.z=s*.1;
 }
 box(body,.13,.12,.10,0,.52,-.29,light);
 const neck=cap(body,.09,.15,0,.85,0,dark);
 const head=group(body,0,1.02,-.07);
 ell(head,.25,.94,1.25,.87,0,.03,0,dark);
 const face=ell(head,.23,.88,1.20,.48,0,.035,-.15,mask);face.rotation.x=-.08;
 // Unbroken porcelain faceplate with a recessed instrument visor.
 box(head,.33,.075,.06,0,.08,-.235,dark);box(head,.22,.022,.067,0,.082,-.27,light);
 box(head,.04,.15,.05,0,-.08,-.232,dark);
 const arms=[],legs=[];
 for(const s of [-1,1]){
  const shoulder=group(body,s*.43,.64,.015);
  ell(shoulder,.19,1.18,.9,1,0,0,0,shell);
  const upper=cap(shoulder,.095,.38,0,-.265,0,fabric);box(shoulder,.105,.30,.095,0,-.22,-.065,edge);
  const elbow=group(shoulder,0,-.51,0);ell(elbow,.105,1,1,1,0,0,0,dark);
  cap(elbow,.085,.37,0,-.24,0,shell);box(elbow,.12,.23,.12,0,-.22,-.035,edge);
  const hand=group(elbow,0,-.51,0);ell(hand,.105,.76,1.25,.55,0,-.04,0,fabric);
  for(let k=0;k<4;k++){
   const f=cap(hand,.022,.15-(k===0||k===3?.025:0),(k-1.5)*.045,-.173,-.017,shell);f.rotation.z=(k-1.5)*.05;
  }const thumb=cap(hand,.027,.10,s*.09,-.025,-.03,shell);thumb.rotation.z=s*.7;
  shoulder.rotation.z=s*.12;arms.push({shoulder,elbow,s});
  const hip=group(root,s*.16,1.20,0);cap(hip,.12,.48,0,-.31,0,fabric);
  box(hip,.14,.38,.16,0,-.28,-.05,shell);
  const knee=group(hip,0,-.59,0);ell(knee,.12,1,1,1,0,0,0,dark);
  cap(knee,.083,.39,0,-.25,0,shell);box(knee,.12,.30,.12,0,-.23,-.04,edge);
  box(knee,.21,.13,.36,0,-.53,-.10,dark);
  legs.push({hip,knee,s});
 }
 const decoy=new T.Group();scene.add(decoy);
 box(decoy,.21,.09,.15,0,.05,0,shell);box(decoy,.14,.028,.1,0,.109,0,light);
 let gait=0,lastTime=0;
 function update(round,level,now){
  const h=round.hunter;root.visible=round.phase==='active'&&h.level===level;decoy.visible=round.phase==='active'&&round.decoy?.level===level;
  if(decoy.visible){decoy.position.set(round.decoy.x,0,round.decoy.z);decoy.rotation.y=now*.35;}
  if(!root.visible){lastTime=now;return;}
  const dt=Math.min(.1,Math.max(0,now-lastTime));lastTime=now;
  const speed=Math.min(5.2,h.moving||0),move=Math.min(1,speed/2.4),stride=speed>3.8?1.05:.74;
  gait+=dt*(speed>3.8?12:8)*Math.max(.08,move);
  root.position.set(h.x,0,h.z);root.rotation.y=h.yaw;
  body.position.y=1.25+Math.sin(gait*2)*.024*move;
  body.rotation.x=(h.state==='chase'?.16:.065)+Math.sin(gait)*.02*move;
  head.rotation.y=.13*Math.sin(now*1.55)+(h.state==='search'?Math.sin(now*2)*.24:0);
  for(const a of arms){const cycle=Math.sin(gait+(a.s===1?0:Math.PI));a.shoulder.rotation.x=cycle*.72*move-(h.state==='chase'?.21:0);a.shoulder.rotation.z=a.s*(.13+move*.035);a.elbow.rotation.x=-.20-Math.max(0,-cycle)*.48*move;}
  for(const l of legs){const cycle=Math.sin(gait+(l.s===1?Math.PI:0));l.hip.rotation.x=cycle*stride*move;l.knee.rotation.x=Math.max(0,-cycle)*.84*move;}
 }
 return {root,decoy,update};
}
// Separate first-person render pass keeps hands from clipping into the camera
// or nearby walls. A visible flashlight and articulated glove silhouettes.
export function createHandView(T){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(72,1,.025,8);
 scene.add(new T.HemisphereLight(0xe6ede4,0x52605b,1.6));
 const lamp=new T.DirectionalLight(0xeaf1e4,1.4);lamp.position.set(1,3,1);scene.add(lamp);
 const material=(color,roughness=.75,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const glove=material(0x454f4c,.91),rubber=material(0x252e2c,.96),sleeve=material(0x667269,.88),seam=material(0x78867e,.9),metal=material(0x636b68,.48,.45),lens=new T.MeshStandardMaterial({color:0xd6e8d1,emissive:0x9ab797,emissiveIntensity:.7,roughness:.25});
 const mk=(p,geo,m,x,y,z)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);p.add(o);return o;};
 const ell=(p,r,sx,sy,sz,x,y,z,m)=>{const o=mk(p,new T.SphereGeometry(r,12,8),m,x,y,z);o.scale.set(sx,sy,sz);return o;};
 const cyl=(p,r,h,x,y,z,m,rx=0)=>{const o=mk(p,new T.CylinderGeometry(r,r,h,12),m,x,y,z);o.rotation.x=rx;return o;};
 const group=(p,x,y,z)=>{const o=new T.Group();o.position.set(x,y,z);p.add(o);return o;};
 function makeHand(side){
  const rig=group(scene,side*.40,-.43,-.66);
  // Forearm points away from the lower viewport edge toward a gently
  // curled hand. Thumb and four fingers have independent joint geometry.
  const arm=mk(rig,new T.CylinderGeometry(.09,.12,.39,12),sleeve,0,-.14,.16);arm.rotation.x=-.68;
  const cuff=mk(rig,new T.CylinderGeometry(.095,.095,.065,12),seam,0,.004,.046);cuff.rotation.x=-.67;
  const palm=group(rig,0,.04,-.030);
  ell(palm,.10,.79,.46,1.15,0,0,0,glove);
  ell(palm,.085,.83,.36,.92,0,.01,.018,rubber);
  for(let i=0;i<4;i++){
   const finger=group(palm,(i-1.5)*.036,0,-.085);finger.rotation.x=-.32;
   const len=.058-(i===0||i===3?.012:0);
   const f=mk(finger,new T.CapsuleGeometry(.016,len,3,7),glove,0,0,-.03);f.rotation.x=Math.PI/2;
   const tip=mk(finger,new T.CapsuleGeometry(.014,.031,3,7),rubber,0,-.024,-.065);tip.rotation.x=1.0;
  }
  const thumb=group(palm,-side*.081,-.007,-.01);thumb.rotation.y=-side*.65;mk(thumb,new T.CapsuleGeometry(.022,.058,3,8),glove,0,0,-.02).rotation.x=Math.PI/2;
  return {rig,palm};
 }
 const left=makeHand(-1),right=makeHand(1);
 const flashlight=group(right.palm,.033,.042,-.048);
 cyl(flashlight,.047,.21,0,0,-.04,metal,Math.PI/2);cyl(flashlight,.062,.066,0,0,-.157,rubber,Math.PI/2);
 cyl(flashlight,.050,.011,0,0,-.193,lens,Math.PI/2);
 for(let i=0;i<5;i++)cyl(flashlight,.049,.015,0,0,.041-i*.035,rubber,Math.PI/2);
 function update(time,speed,sprint,flash,visible,reduced){
  scene.visible=visible;const strength=Math.min(1,speed/3.3),amp=reduced?.011:.035;
  const wave=time*(sprint?11:7.5),swing=Math.sin(wave)*amp*strength;
  left.rig.position.set(-.43,-.48+(sprint?.04:0)+swing,-.69+Math.abs(swing));right.rig.position.set(.39,-.44+(sprint?.015:0)-swing,-.64+Math.abs(swing));
  left.rig.rotation.x=.04+Math.sin(wave)*.13*strength;right.rig.rotation.x=-.025-Math.sin(wave)*.08*strength;
  flashlight.visible=flash;left.rig.visible=sprint||speed>1.3;right.rig.visible=true;
 }
 function resize(aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}
 function render(renderer){if(!scene.visible)return;const old=renderer.autoClear;renderer.autoClear=false;renderer.clearDepth();renderer.render(scene,camera);renderer.autoClear=old;}
 return {scene,camera,update,resize,render};
}
