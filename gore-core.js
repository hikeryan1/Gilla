// Staged grab: 1st catch one arm, 2nd the other (immobile), 3rd head or torso, then death.
import {GLTFLoader} from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';

export function createGore(T,scene,host){
 let parts=null,stage=0,seq=null,grace=0,pinned=null,finisher=null,dead=false;
 new GLTFLoader().load(new URL('./models/Gilla_Player_Dismembered.glb',import.meta.url).href,g=>parts=g.scene,undefined,e=>console.warn('Gore model missing',e));
 const overlay=document.createElement('div');
 overlay.style.cssText='position:absolute;inset:0;pointer-events:none;opacity:0;z-index:2;background:radial-gradient(circle at 12% 78%,#8a0000 0 9%,transparent 16%),radial-gradient(circle at 88% 70%,#6d0000 0 7%,transparent 14%),radial-gradient(circle at 72% 14%,#900 0 4%,transparent 9%),radial-gradient(ellipse at center,transparent 35%,#4a0000 100%)';
 host.appendChild(overlay);
 const props=[],drops=[],dropGeo=new T.SphereGeometry(.022,6,4),dropMat=new T.MeshBasicMaterial({color:0x8b0000});
 const V=()=>new T.Vector3();let lastRig=null;

 // Supplied blood: animated burst model plus a 4x4 atlas of floor splats.
 let blood=null,burstSize=1;const bursts=[],decals=[];
 new GLTFLoader().load(new URL('./models/Gilla_BloodSplatter.glb',import.meta.url).href,g=>{
  const mixer=new T.AnimationMixer(g.scene),box=new T.Box3(),clip=g.animations[0];
  if(clip){mixer.clipAction(clip).play();for(let i=1;i<6;i++){mixer.setTime(clip.duration*i/6);g.scene.updateMatrixWorld(true);box.union(new T.Box3().setFromObject(g.scene));}mixer.setTime(0);mixer.stopAllAction();}
  else box.setFromObject(g.scene);
  const size=box.getSize(V());burstSize=Math.max(size.x,size.y,size.z,.001);blood=g;
 },undefined,e=>console.warn('Blood model missing',e));
 const atlas=new T.TextureLoader().load(new URL('./models/Gilla_BloodSplats_0.png',import.meta.url).href);atlas.colorSpace=T.SRGBColorSpace;
 const splatGeo=Array.from({length:16},(_,i)=>{const g=new T.PlaneGeometry(1,1),uv=g.attributes.uv;for(let k=0;k<uv.count;k++)uv.setXY(k,(uv.getX(k)+i%4)/4,(uv.getY(k)+Math.floor(i/4))/4);g.rotateX(-Math.PI/2);return g;});
 const splatMat=new T.MeshBasicMaterial({map:atlas,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
 function splat(x,y,z,size){const m=new T.Mesh(splatGeo[Math.random()*16|0],splatMat);m.position.set(x,y+.02+Math.random()*.004,z);m.rotation.y=Math.random()*6.28;m.scale.setScalar(size);scene.add(m);decals.push(m);if(decals.length>60)scene.remove(decals.shift());}
 function burst(at,dir,size){
  if(!blood?.animations[0])return;
  const holder=new T.Group(),model=blood.scene.clone(true),mixer=new T.AnimationMixer(model),action=mixer.clipAction(blood.animations[0]);
  action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
  model.traverse(o=>{if(o.isMesh)o.frustumCulled=false;});
  model.scale.multiplyScalar(size/burstSize);model.position.multiplyScalar(size/burstSize);
  holder.add(model);holder.position.copy(at);holder.rotation.y=Math.atan2(dir.x,dir.z);scene.add(holder);
  bursts.push({o:holder,mixer,life:blood.animations[0].duration});
 }

 // A copy of one named piece, centred and scaled to a given size in metres.
 function piece(names,size){
  const holder=new T.Group(),inner=new T.Group();
  for(const name of names){const src=parts?.getObjectByName(name);if(src){src.updateWorldMatrix(true,true);const c=src.clone(true);src.matrixWorld.decompose(c.position,c.quaternion,c.scale);inner.add(c);}}
  if(!inner.children.length)inner.add(new T.Mesh(new T.BoxGeometry(.12,.6,.12),new T.MeshStandardMaterial({color:0x4f7a3a})));
  const box=new T.Box3().setFromObject(inner),s=box.getSize(V()),k=size/Math.max(s.x,s.y,s.z,.001);
  inner.position.copy(box.getCenter(V())).multiplyScalar(-k);inner.scale.setScalar(k);holder.add(inner);scene.add(holder);return holder;
 }
 // A detached arm pivots at its shoulder, so it can be lined up with your real one.
 function armPiece(name,length){
  const holder=piece([name],1),inner=holder.children[0];inner.position.set(0,0,0);inner.scale.setScalar(1);
  holder.position.set(0,0,0);holder.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(inner),c=box.getCenter(V()),out=c.x<0?-1:1;
  const shoulder=new T.Vector3(out<0?box.max.x-.05:box.min.x+.05,box.max.y-.06,c.z),hand=new T.Vector3(out<0?box.min.x+.05:box.max.x-.05,box.min.y+.06,c.z);
  const span=hand.sub(shoulder),k=length/Math.max(span.length(),.001);
  inner.scale.setScalar(k);inner.position.copy(shoulder).multiplyScalar(-k);holder.userData.axis=span.normalize();return holder;
 }
 const aimArm=(o,dir)=>o.quaternion.setFromUnitVectors(o.userData.axis,dir.clone().normalize());
 function toss(o,vel){props.push({o,v:vel,spin:new T.Vector3(Math.random()*8-4,Math.random()*6-3,Math.random()*8-4),floor:seq.floor});}
 function squirt(at,dir,n){for(let i=0;i<n;i++){const m=new T.Mesh(dropGeo,dropMat);m.position.copy(at);scene.add(m);
  drops.push({o:m,life:1.6,floor:seq.floor,v:dir.clone().multiplyScalar(1+Math.random()*2).add(new T.Vector3(Math.random()-.5,Math.random()*1.4,Math.random()-.5))});}}

 function reset(){
  stage=0;seq=null;grace=0;pinned=null;finisher=null;dead=false;overlay.style.opacity=0;if(lastRig)lastRig.group.visible=true;
  for(const p of [...props,...drops,...bursts])scene.remove(p.o);for(const m of decals)scene.remove(m);props.length=drops.length=bursts.length=decals.length=0;
 }
 function grab(hunter,player,floor){
  stage++;
  seq={t:0,floor,eye:null,done:false,kind:stage<3?'arm':(finisher=Math.random()<.5?'head':'half'),side:stage===1?'Gilla_ArmL':'Gilla_ArmR'};
  if(stage===2)pinned={x:player.x,y:player.y,z:player.z};
 }
 // Call after the normal camera is placed; overrides it while a grab plays.
 function update(dt,hunter,hunterView,camera,rig){
  if(rig)lastRig=rig;
  // Remember where the grabbed arm really is before it is hidden.
  if(rig&&seq?.kind==='arm'&&!seq.real){const c=rig.chains[seq.side==='Gilla_ArmL'?'left':'right'];
   if(c){rig.group.updateMatrixWorld(true);seq.real={shoulder:c.upper.getWorldPosition(V()),hand:c.hand.getWorldPosition(V())};}}
  if(rig)for(const [side,lost] of [['left',stage>=1],['right',stage>=2]])rig.chains[side]?.upper.scale.setScalar(lost?.001:1);
  if(grace>0)grace-=dt;
  for(const p of props){p.v.y-=7*dt;p.o.position.addScaledVector(p.v,dt);
   if(p.o.position.y<p.floor+.12){p.o.position.y=p.floor+.12;p.v.set(0,0,0);p.spin.set(0,0,0);
    // A landed arm lies flat instead of sticking into the floor.
    if(p.o.userData.axis){const flat=p.o.userData.axis.clone().applyQuaternion(p.o.quaternion);flat.y=0;if(flat.lengthSq()<.01)flat.set(1,0,0);aimArm(p.o,flat);}}
   p.o.rotation.x+=p.spin.x*dt;p.o.rotation.y+=p.spin.y*dt;p.o.rotation.z+=p.spin.z*dt;}
  for(let i=drops.length-1;i>=0;i--){const d=drops[i];d.life-=dt;
   if(d.o.position.y>d.floor+.015){d.v.y-=9*dt;d.o.position.addScaledVector(d.v,dt);}else{splat(d.o.position.x,d.floor,d.o.position.z,.14+Math.random()*.25);d.life=0;}
   if(d.life<=0){scene.remove(d.o);drops.splice(i,1);}}
  for(let i=bursts.length-1;i>=0;i--){const b=bursts[i];b.mixer.update(dt);b.life-=dt;if(b.life<=0){scene.remove(b.o);bursts.splice(i,1);}}
  if(rig)rig.group.visible=!(finisher&&(dead||seq?.done));
  if(!seq){overlay.style.opacity=dead?.55:stage?.3*Math.min(stage,2):0;return;}
  const s=seq;s.t+=dt;
  const eye=s.eye??=camera.position.clone();
  const toward=V().set(hunter.pos.x-eye.x,0,hunter.pos.z-eye.z);if(toward.lengthSq()<.01)toward.set(0,0,-1);toward.normalize();
  const right=V().set(-toward.z,0,toward.x);
  // A point relative to your eyes: forward, to the right, up.
  const at=(f,r,u)=>V().copy(eye).addScaledVector(toward,f).addScaledVector(right,r).add(new T.Vector3(0,u,0));
  const ease=(a,b)=>{const k=Math.min(1,Math.max(0,(s.t-a)/(b-a)));return k*k*(3-2*k);};
  const face=at(1.15,0,0);
  // Two straining tugs, then a hard tear that overshoots and recoils.
  const bump=c=>Math.max(0,1-Math.abs(s.t-c)/.11),tug=bump(.85)*.45+bump(1.08)*.75;
  const tear=s.t<1.25?0:1-Math.exp(-(s.t-1.25)*9)*Math.cos((s.t-1.25)*11);
  const shake=(tug+Math.exp(-Math.abs(s.t-1.3)*6))*.022,jitter=()=>Math.sin(s.t*47+Math.random())*shake;
  hunterView.update(hunter,dt);
  hunterView.group.position.set(face.x,s.floor,face.z);hunterView.group.rotation.y=Math.atan2(toward.x,toward.z);
  camera.position.copy(eye).addScaledVector(toward,tug*.09-tear*Math.exp(-Math.max(0,s.t-1.25)*3)*.14);camera.lookAt(face.x,eye.y+.1,face.z);
  camera.position.x+=jitter();camera.position.y+=jitter();camera.rotation.z+=jitter()*3;
  const reachIn=ease(0,.65);let hands,lean=ease(0,.6)*.7+tug*.5-tear*.6;
  if(s.kind==='arm'){
   const sign=s.side==='Gilla_ArmL'?-1:1,shoulder=at(.42+tug*.09,sign*.3,-.3),yank=tear;
   const pulling=at(.42+tug*.12+yank*.4,sign*(.3+tug*.06+yank*.45),-.3+yank*.12);
   const grabber=at(1.0,sign*.35,-.5).lerp(pulling,reachIn);
   const holder=at(1.0,-sign*.35,-.5).lerp(at(.45,-sign*.28,-.28),reachIn);
   hands=[grabber,holder];
   const real=s.real??{shoulder,hand:shoulder.clone().add(new T.Vector3(0,-.6,0))};
   const length=s.length??=Math.min(.9,Math.max(.45,real.shoulder.distanceTo(real.hand)));
   s.arm??=armPiece(s.side,length);
   if(!s.flung){
    // Starts exactly on your arm, turns toward the Grinner's grip, then leaves with it.
    const wrist=real.hand.clone().lerp(grabber,reachIn),dir=wrist.clone().sub(real.shoulder).normalize();
    aimArm(s.arm,dir);
    s.arm.position.copy(s.t<1.25?real.shoulder:grabber.clone().addScaledVector(dir,-length));
   }
   if(s.t>1.25&&!s.done){s.done=true;overlay.style.opacity=1;burst(real.shoulder,right.clone().multiplyScalar(sign),.9);splat(real.shoulder.x,s.floor,real.shoulder.z,1.1);}
   if(s.t>1.9&&!s.flung){s.flung=true;toss(s.arm,right.clone().multiplyScalar(sign*2.5).add(new T.Vector3(0,1.5,0)));}
   if(s.done&&s.t<2.6){squirt(real.shoulder,right.clone().multiplyScalar(sign*.6).addScaledVector(toward,.5),5);overlay.style.opacity=.85-(s.t-1.25)*.4;}
   if(s.t>2.7){seq=null;grace=stage===1?4:2.5;hunter.caught=false;hunterView.update(hunter,0);return;}
  }else if(s.kind==='head'){
   // You stay behind your own eyes while your head is carried away.
   const lift=ease(1.3,2.1),twist=tug*.07,head=at(lift*.55+twist,twist*.5,lift*.3+twist*.6);
   hands=[-1,1].map(side=>at(1.0,side*.4,-.4).lerp(V().copy(head).addScaledVector(right,side*.2).addScaledVector(toward,.14).add(new T.Vector3(0,-.12,0)),reachIn));
   if(s.t>1.3){
    if(!s.done){s.done=true;s.neck=at(0,0,-.25);s.body=piece(['Half_Plus','Half_Minus'],.85);s.body.position.copy(at(0,0,-.65));
     burst(s.neck,new T.Vector3(0,0,1),1);splat(eye.x,s.floor,eye.z,1.8);}
    camera.position.copy(head);camera.lookAt(at((1-lift)*1.2,0,-.75*lift));camera.rotateZ(Math.sin(s.t*2.2)*.25*lift);
    if(s.t<2.9)squirt(s.neck,new T.Vector3(0,2,0),6);
    if(s.t>2.4&&!s.fell){s.fell=true;toss(s.body,toward.clone().multiplyScalar(-.5));}
   }
  }else{
   const pull=tear,drop=ease(2.1,3);
   hands=[-1,1].map(side=>at(1.0,side*.4,-.4).lerp(at(.35+tug*.05,side*(.24+tug*.09+pull*.55),-.48),reachIn));
   if(s.t>1.3){
    if(!s.done){s.done=true;s.neck=at(.25,0,-.5);s.halves=[['Half_Minus',-1],['Half_Plus',1]].map(([n,side])=>({side,o:piece([n],.75)}));
     burst(s.neck,right,1.1);burst(s.neck,right.clone().negate(),1.1);splat(eye.x,s.floor,eye.z,2);}
    if(!s.fell)for(const h of s.halves){h.o.position.copy(at(.25,h.side*(.1+pull*.5),-.6));h.o.rotation.z=h.side*pull*.5;}
    if(s.t<2.9)squirt(s.neck,new T.Vector3(0,1.4,0),7);
    if(s.t>2.4&&!s.fell){s.fell=true;for(const h of s.halves)toss(h.o,right.clone().multiplyScalar(h.side*1.2));}
    // Look down at your own body, then collapse.
    camera.position.y=eye.y-drop*.75;camera.lookAt(at(.35,0,-.65+drop*.5));camera.rotateZ(drop*.6);
   }
  }
  // Hands move with weight instead of snapping between poses.
  const follow=1-Math.exp(-dt*22);s.hands??=hands.map(v=>v.clone());s.hands.forEach((v,i)=>v.lerp(hands[i],follow));
  hunterView.reach?.(s.hands,ease(.4,.75),lean);
  if(s.kind!=='arm'){
   overlay.style.opacity=Math.max(0,s.t-2.2)*.6;
   if(s.t>3.8&&!dead){dead=true;const c=document.getElementById('hunter-caught');if(c){c.hidden=false;const t=c.querySelector('strong');if(t)t.textContent='You died';}}
  }
 }
 return {reset,grab,update,
  get busy(){return !!seq;},get holding(){return grace>0;},get finishing(){return !!finisher;},get dead(){return dead;},get stage(){return stage;},get pinned(){return pinned;}};
}
