import {buildArmShell} from './halls-arm-shell.js?v=39';
// Imported user-provided skinned actors. No locomotion/root translation is
// authored here: the movement core remains authoritative.
const ACTOR_URLS={player:new URL('./assets/models/player.glb.gz?v=39',import.meta.url),monster:new URL('./assets/models/monster.glb.gz?v=40',import.meta.url)};
export async function loadHallsActor(kind){
 const {GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js');
 const response=await fetch(ACTOR_URLS[kind]);if(!response.ok)throw Error('Model download '+response.status);
 let bytes=await response.arrayBuffer();
 // Some static hosts may transparently decompress .gz; inspect magic first.
 if(new Uint8Array(bytes)[0]===31){
  if(!globalThis.DecompressionStream)throw Error('This browser cannot decompress model assets');
  bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 }
 return new GLTFLoader().parseAsync(bytes,'');
}
function animationBank(T,gltf){
 const mixer=new T.AnimationMixer(gltf.scene),actions=new Map(gltf.animations.map(c=>[c.name,mixer.clipAction(c)]));let current=null;
 return {names:[...actions.keys()],play(name,dt,rate=1){
  const next=actions.get(name)??actions.get('Idle');if(!next)return;
  if(next!==current){if(current)current.fadeOut(.18);next.reset().setEffectiveWeight(1).setEffectiveTimeScale(rate).fadeIn(current?.isRunning()? .18 : .01).play();current=next;}else current.setEffectiveTimeScale(rate);
  mixer.update(Math.min(.06,Math.max(0,dt||0)));
 }};
}
// A plane-cut closed shell retains the model's actual fur, hands and arm
// geometry, without exposing jagged weight-filtered torso polygons.
export function armOnlyGeometry(T,mesh){
 const g=mesh.geometry,a=g.attributes;
 if(!g.index||!a.skinIndex||!a.skinWeight||!a.uv||!a.normal)throw Error('Player body is not indexed/skinned');
 const shell=buildArmShell({positions:a.position.array,normals:a.normal.array,uvs:a.uv.array,joints:a.skinIndex.array,weights:a.skinWeight.array,indices:g.index.array,boneNames:mesh.skeleton.bones.map(b=>b.name)});
 const result=new T.BufferGeometry();
 result.setAttribute('position',new T.Float32BufferAttribute(shell.positions,3));
 result.setAttribute('normal',new T.Float32BufferAttribute(shell.normals,3));
 result.setAttribute('uv',new T.Float32BufferAttribute(shell.uvs,2));
 result.setAttribute('skinIndex',new T.Uint16BufferAttribute(shell.joints,4));
 result.setAttribute('skinWeight',new T.Float32BufferAttribute(shell.weights,4));
 result.setIndex(shell.indices);result.computeBoundingSphere();return result;
}
export function createRiggedPlayer(T,gltf){
 const group=new T.Group(),model=gltf.scene;group.name='Player imported rig';group.add(model);
 model.rotation.y=Math.PI;model.scale.setScalar(1.92);model.position.y=-.245;
 const body=model.getObjectByName('body_mesh'),eyes=model.getObjectByName('eyes_mesh');
 if(!body?.isSkinnedMesh)throw Error('Missing body rig');
 const full=body.geometry,arms=armOnlyGeometry(T,body),bank=animationBank(T,gltf),chains={};
 const fullMaterial=body.material,armMaterial=fullMaterial.clone();armMaterial.side=T.FrontSide;
 for(const [side,s] of [['left','L'],['right','R']]){
  const upper=model.getObjectByName('upperarm_'+s),lower=model.getObjectByName('forearm_'+s),hand=model.getObjectByName('hand_'+s);
  if(!upper||!lower||!hand)throw Error('Missing '+side+' arm joints');
  chains[side]={upper,lower,hand,restHand:hand.quaternion.clone(),palm:new T.Vector3(s==='L'?-.817:.822,.558,.132).normalize()};
 }
 model.traverse(o=>{if(o.isSkinnedMesh){o.frustumCulled=false;o.castShadow=false;o.receiveShadow=false;}});
 let firstPerson=null;
 const v=p=>new T.Vector3(p.x,p.y,p.z);
 const toWorld=p=>group.localToWorld(v(p));
 function setPos(bone,pos){bone.position.copy(bone.parent.worldToLocal(pos.clone()));bone.updateWorldMatrix(false,true);}
 function setRot(bone,q){const parent=bone.parent.getWorldQuaternion(new T.Quaternion());bone.quaternion.copy(parent.invert().multiply(q));bone.updateWorldMatrix(false,true);}
 function aim(bone,child,end){
  const start=bone.getWorldPosition(new T.Vector3()),current=child.getWorldPosition(new T.Vector3()).sub(start),desired=end.clone().sub(start);
  if(current.lengthSq()<1e-8||desired.lengthSq()<1e-8)return;
  const rotation=new T.Quaternion().setFromUnitVectors(current.normalize(),desired.normalize());
  setRot(bone,rotation.multiply(bone.getWorldQuaternion(new T.Quaternion())));
  setPos(child,end);
 }
 function drive(side,pose){
  if(!pose?.solved)return;const c=chains[side],s=pose.solved;
  const shoulder=toWorld(s.shoulder),elbow=toWorld(s.elbow),wrist=toWorld(s.wrist);
  setPos(c.upper,shoulder);aim(c.upper,c.lower,elbow);aim(c.lower,c.hand,wrist);
  // The original mesh has integrated fingers; preserve the supplied hand
  // shape and rotate the whole palm without inventing individual finger bones.
  c.hand.quaternion.copy(c.restHand);c.hand.updateWorldMatrix(false,true);
  if(pose.normal){const q=c.hand.getWorldQuaternion(new T.Quaternion()),normal=v(pose.normal).transformDirection(group.matrixWorld),current=c.palm.clone().applyQuaternion(q);
   if(current.dot(normal)<0)current.negate();const align=new T.Quaternion().setFromUnitVectors(current,normal);
   setRot(c.hand,align.multiply(q));
  }
 }
 function update({dt=0,speed=0,inspecting=false,preview='Idle',poses={}}={}){
  if(firstPerson===inspecting||firstPerson===null){firstPerson=!inspecting;body.geometry=full;body.material=fullMaterial;model.position.y=inspecting?0:-.245;model.position.z=firstPerson?.14:0;if(eyes)eyes.visible=!firstPerson;}
  // Full-body clips remain unmodified in the inspection view; action IK
  // replaces only the six relevant arm joints in first person.
  const name=inspecting?preview:speed>4.1?'Run':speed>.35?'Walk':'Idle';
  bank.play(name,dt,inspecting?1:name==='Run'?Math.min(1.65,Math.max(.72,speed/5)):name==='Walk'?Math.min(1.4,Math.max(.65,speed/2.7)):1);
  // Your whole body shows in first person; only the head is tucked away so it can't block the camera.
  model.getObjectByName('head')?.scale.setScalar(firstPerson?.001:1);
  group.updateMatrixWorld(true);if(!inspecting)for(const side of ['left','right'])drive(side,poses[side]);
 }
 return {group,model,body,eyes,chains,update,animations:bank.names};
}
export function createRiggedHunter(T,gltf){
 const group=new T.Group(),model=gltf.scene;group.name='Grinner imported rig';group.add(model);
 model.rotation.y=Math.PI+.12368;model.scale.setScalar(1.23);model.position.y=-.035;
 const bank=animationBank(T,gltf);model.traverse(o=>{if(o.isSkinnedMesh){o.frustumCulled=false;o.castShadow=false;if(!o.material?.map)throw Error("Missing supplied Grinner albedo");o.material.map.anisotropy=4;}});
 model.updateMatrixWorld(true);
 const arms=['L','R'].map(side=>({side,upper:model.getObjectByName('upperarm_'+side),lower:model.getObjectByName('lowerarm_'+side),hand:model.getObjectByName('hand_'+side)})).filter(c=>c.upper&&c.lower&&c.hand);
 function setRot(bone,q){bone.quaternion.copy(bone.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));bone.updateWorldMatrix(false,true);}
 function aim(bone,child,goal){const start=bone.getWorldPosition(new T.Vector3()),current=child.getWorldPosition(new T.Vector3()).sub(start),desired=goal.clone().sub(start);if(current.lengthSq()<1e-8||desired.lengthSq()<1e-8)return;const q=new T.Quaternion().setFromUnitVectors(current.normalize(),desired.normalize());setRot(bone,q.multiply(bone.getWorldQuaternion(new T.Quaternion())));}
 // Retarget the supplied long-arm skeleton to the wall on alternate reaches.
 // The original Walk/Run mixer still drives all other joints.
 function wallPose(c,h){
  const side=c.side==='L'?-1:1,phase=(h.elapsed*3.4+(side<0?0:.5))%1;
  const sh=c.upper.getWorldPosition(new T.Vector3()),el=c.lower.getWorldPosition(new T.Vector3()),hand=c.hand.getWorldPosition(new T.Vector3());
  const l1=sh.distanceTo(el),l2=el.distanceTo(hand),reach=l1+l2-.025;
  if(l1<.05||l2<.05)return;
  const normal=h.wall.normal,surface=h.wall.surface,axis=h.wall.axis;
  const planted=phase<.55,raise=planted?.45-(phase/.55)*.56:-.11+(.56*(phase-.55)/.45);
  const target=group.localToWorld(new T.Vector3(side*.41,1.48+raise,-.66));target[axis]=surface+normal[axis]*.065;
  if(!planted)target[axis]+=normal[axis]*.23*Math.sin(Math.PI*(phase-.55)/.45);
  const delta=target.clone().sub(sh),dist=Math.min(reach,Math.max(.08,delta.length())),dir=delta.normalize(),end=sh.clone().addScaledVector(dir,dist);
  const along=(l1*l1-l2*l2+dist*dist)/(2*dist),rad=Math.sqrt(Math.max(.0001,l1*l1-along*along));
  const pole=new T.Vector3(side,-.65,.3).transformDirection(group.matrixWorld);pole.addScaledVector(dir,-pole.dot(dir)).normalize();
  const elbow=sh.clone().addScaledVector(dir,along).addScaledVector(pole,rad);
  aim(c.upper,c.lower,elbow);aim(c.lower,c.hand,end);
 }
 // Grab pose: put each hand on a world-space point and close the fingers.
 const fingers=[];for(const c of arms)for(const f of ['index','pinkie','thumb']){const b=[1,2,3].map(i=>model.getObjectByName(f+i+'_'+c.side));if(b.every(Boolean))fingers.push({c,b,rest:b.map(x=>x.quaternion.clone())});}
 const torso=['spine','chest','head'].map(n=>model.getObjectByName(n)).filter(Boolean);let saved=null;
 function restore(){if(saved){torso.forEach((b,i)=>b.quaternion.copy(saved[i]));saved=null;}}
 function reach(targets,grip=0,lean=0){
  restore();saved=torso.map(b=>b.quaternion.clone());
  group.updateMatrixWorld(true);
  const side=new T.Vector3(1,0,0).applyQuaternion(group.quaternion);
  torso.forEach((b,i)=>setRot(b,new T.Quaternion().setFromAxisAngle(side,-lean*[.18,.22,i===2?-.15:0][i]).multiply(b.getWorldQuaternion(new T.Quaternion()))));
  const shoulder=c=>c.upper.getWorldPosition(new T.Vector3());
  const order=[...arms].sort((a,b)=>shoulder(a).distanceToSquared(targets[0])-shoulder(b).distanceToSquared(targets[0]));
  order.forEach((c,i)=>{
   const target=targets[i];if(!target)return;
   const sh=shoulder(c),el=c.lower.getWorldPosition(new T.Vector3()),hand=c.hand.getWorldPosition(new T.Vector3());
   const l1=sh.distanceTo(el),l2=el.distanceTo(hand);if(l1<.05||l2<.05)return;
   const dir=target.clone().sub(sh),d=Math.min(l1+l2-.02,Math.max(.1,dir.length()));dir.normalize();
   const along=(l1*l1-l2*l2+d*d)/(2*d),rad=Math.sqrt(Math.max(.0001,l1*l1-along*along));
   const pole=sh.clone().sub(group.position).setY(-.8);pole.addScaledVector(dir,-pole.dot(dir)).normalize();
   aim(c.upper,c.lower,sh.clone().addScaledVector(dir,along).addScaledVector(pole,rad));aim(c.lower,c.hand,sh.clone().addScaledVector(dir,d));
  });
  for(const f of fingers){f.b.forEach((x,i)=>x.quaternion.copy(f.rest[i]));f.c.hand.updateWorldMatrix(false,true);
   const palm=f.c.hand.getWorldPosition(new T.Vector3());
   for(let i=0;i<2;i++){const a=f.b[i].getWorldPosition(new T.Vector3()),n=f.b[i+1].getWorldPosition(new T.Vector3());aim(f.b[i],f.b[i+1],n.lerp(palm.clone().setY(palm.y-.06),grip*(i?.75:.45)));}}
 }
 return {group,reach,animations:bank.names,update(h,dt){restore();const kind=h.caught?null:h.jump?.kind;
  // Turn thin for a gap, flatten out to crawl over a wall.
  group.scale.set(kind==='squeeze'?.45:1,kind==='climb'?.6:1,1);group.position.set(h.pos.x,h.world.nav.base+(h.pos.y||0),h.pos.z);group.rotation.y=h.yaw;
  const climbing=h.motion==='climb',jumping=h.motion==='jump'||h.motion==='fall';
  const name=climbing?'Run':jumping?'Run':h.speed<.14?'Idle':h.speed>3.6?'Run':'Walk';
  const rate=climbing?1.22:jumping?.9:name==='Run'?Math.min(2.1,Math.max(.85,h.speed/5.25)):name==='Walk'?Math.min(1.8,Math.max(.75,h.speed/1.85)):1;
  bank.play(name,dt,rate);group.updateMatrixWorld(true);if(climbing&&h.wall)for(const c of arms)wallPose(c,h);
 }};
}
