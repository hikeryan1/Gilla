import * as T from 'three';
import {GLTFLoader} from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import {loadHallsActor,createRiggedHunter} from './halls-rigged-actors.js?v=44';

const renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));document.body.appendChild(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color(0x2a260f);
const camera=new T.PerspectiveCamera(75,1,.08,200);camera.rotation.order='YXZ';
const resize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();};onresize=resize;resize();
scene.add(new T.HemisphereLight(0xfff4c0,0x6b5a20,2.2));const sun=new T.DirectionalLight(0xfff0b0,1.2);sun.position.set(8,20,5);scene.add(sun);
const msg=document.getElementById('msg');

// Room: 44 m square with yellow striped wallpaper.
const paper=document.createElement('canvas');paper.width=paper.height=128;const c=paper.getContext('2d');
c.fillStyle='#c9b458';c.fillRect(0,0,128,128);c.fillStyle='#b7a148';for(let x=0;x<128;x+=16)c.fillRect(x,0,5,128);
const tex=new T.CanvasTexture(paper);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(6,2);
const wallMat=new T.MeshStandardMaterial({map:tex,roughness:1}),solids=[];
function box(x,z,w,d,h,mat=wallMat){const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat);m.position.set(x,h/2,z);scene.add(m);solids.push({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,h});}
for(const [x,z,w,d] of [[0,-22,45,1],[0,22,45,1],[-22,0,1,45],[22,0,1,45]])box(x,z,w,d,11);
box(-11,-9,12,1,3.5);                       // wall to climb
box(6.4,-9,11,1,6);box(16.4,-9,8.4,1,6);    // wall with a thin gap at x=12
for(const [x,z] of [[-13,9],[13,9],[-7,-16],[7,16]])box(x,z,2,2,11);
const floor=new T.Mesh(new T.PlaneGeometry(44,44),new T.MeshStandardMaterial({color:0x8d7b3a,roughness:1}));floor.rotation.x=-Math.PI/2;scene.add(floor);
const pad=new T.Mesh(new T.CylinderGeometry(2,2.2,.15,48),new T.MeshStandardMaterial({color:0x3a0d0d,emissive:0x550808}));pad.position.y=.07;scene.add(pad);
const ring=new T.Mesh(new T.TorusGeometry(2,.07,8,64),new T.MeshBasicMaterial({color:0xff3322}));ring.rotation.x=Math.PI/2;ring.position.y=.17;scene.add(ring);

// Practice dummies made from the dismemberable player model.
const load=url=>new Promise((ok,no)=>new GLTFLoader().load(url,ok,undefined,no));
const dummies=[],flying=[];let blood=null;
load('./models/Gilla_Player_Dismembered.glb').then(g=>{
 const box3=new T.Box3().setFromObject(g.scene),s=1.5/Math.max(.001,box3.getSize(new T.Vector3()).y);
 for(const [x,z] of [[-8,3],[9,4],[0,-15],[14,-15]]){const m=g.scene.clone(true),holder=new T.Group();m.scale.multiplyScalar(s);m.position.multiplyScalar(s);m.position.y-=box3.min.y*s;holder.add(m);holder.position.set(x,0,z);scene.add(holder);dummies.push({holder,hits:0});}
}).catch(e=>console.warn('Dummies unavailable',e));
load('./models/Gilla_BloodSplatter.glb').then(g=>blood=g).catch(e=>console.warn(e));
const bursts=[];
function splash(at){
 if(!blood?.animations[0])return;const m=blood.scene.clone(true),mixer=new T.AnimationMixer(m),holder=new T.Group();
 mixer.clipAction(blood.animations[0]).setLoop(T.LoopOnce,1).play();const size=new T.Box3().setFromObject(m).getSize(new T.Vector3());
 holder.scale.setScalar(1.4/Math.max(size.x,size.y,size.z,.1));holder.add(m);holder.position.copy(at);scene.add(holder);bursts.push({holder,mixer,life:blood.animations[0].duration});
}

// The Grinner.
let grinner=null;const fake={pos:{x:0,y:.15,z:0},yaw:Math.PI,speed:0,motion:'ground',caught:false,jump:null,elapsed:0,world:{nav:{base:0}}};
loadHallsActor('monster').then(g=>{grinner=createRiggedHunter(T,g);scene.add(grinner.group);msg.textContent='Walk onto the red pad and touch the Grinner.';})
 .catch(e=>{console.warn(e);msg.textContent='The Grinner could not load. Reload to try again.';});

const keys={};
addEventListener('keydown',e=>keys[e.key.toLowerCase()]=true);addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
for(const b of document.querySelectorAll('button[data-k]')){b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[b.dataset.k]=true;};b.onpointerup=b.onpointercancel=()=>keys[b.dataset.k]=false;}
let drag=null;const me={x:0,y:0,z:12,vy:0,yaw:0,pitch:0,monster:false,grab:0};
renderer.domElement.onpointerdown=e=>drag={x:e.clientX,y:e.clientY,id:e.pointerId};
addEventListener('pointerup',e=>{if(drag?.id===e.pointerId)drag=null;});
addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;me.yaw-=(e.clientX-drag.x)*.006;me.pitch=T.MathUtils.clamp(me.pitch-(e.clientY-drag.y)*.005,-1.2,1.2);drag.x=e.clientX;drag.y=e.clientY;});

const blocker=(x,z,r,y)=>solids.find(s=>y<s.h-.05&&x>s.x0-r&&x<s.x1+r&&z>s.z0-r&&z<s.z1+r);
function supportAt(x,z,r,y){let top=0;for(const s of solids)if(s.h<=y+.3&&x>s.x0-r&&x<s.x1+r&&z>s.z0-r&&z<s.z1+r)top=Math.max(top,s.h);return top;}
let last=performance.now(),time=0;
renderer.setAnimationLoop(now=>{
 const dt=Math.min(.05,(now-last)/1000);last=now;time+=dt;
 const pads=[...(navigator.getGamepads?.()??[])].filter(Boolean),axis=i=>pads.reduce((v,p)=>Math.abs(p.axes[i]??0)>.18?p.axes[i]:v,0),button=i=>pads.some(p=>p.buttons[i]?.pressed);
 me.yaw-=axis(2)*2.5*dt;me.pitch=T.MathUtils.clamp(me.pitch-axis(3)*1.8*dt,-1.2,1.2);
 let f=(keys.w?1:0)-(keys.s?1:0)-axis(1),r=(keys.d?1:0)-(keys.a?1:0)+axis(0);const l=Math.max(1,Math.hypot(f,r));f/=l;r/=l;
 const speed=me.monster?11:4.5,sin=Math.sin(me.yaw),cos=Math.cos(me.yaw),dx=(-sin*f+cos*r)*speed*dt,dz=(-cos*f-sin*r)*speed*dt;
 const slit=me.monster&&Math.abs(me.x-12)<.9&&Math.abs(me.z+9)<2,radius=me.monster?(slit?.15:.55):.35;
 let climbing=false;
 for(const [ax,d] of [['x',dx],['z',dz]]){
  const next={x:me.x,z:me.z};next[ax]+=d;const hit=d&&blocker(next.x,next.z,radius,me.y);
  if(!hit)me[ax]=next[ax];else if(me.monster)climbing=true;
 }
 const ground=supportAt(me.x,me.z,radius,me.y);
 if(climbing){me.y=Math.min(11,me.y+6.5*dt);me.vy=0;}
 else{if((keys[' ']||button(0))&&me.y<=ground+.02)me.vy=me.monster?11:5;me.vy-=20*dt;me.y+=me.vy*dt;if(me.y<ground){me.y=ground;me.vy=0;}}
 if(!me.monster&&grinner&&Math.hypot(me.x,me.z)<1.1){me.monster=true;me.y=.2;msg.textContent='You are the Grinner. Run, jump high, push into walls to climb, slip through the gap, and Grab the dummies.';}
 const eye=me.monster?2.15:1.65;
 camera.position.set(me.x,me.y+eye,me.z);camera.rotation.set(me.pitch,me.yaw,0);
 const forward=new T.Vector3(-sin,0,-cos),right=new T.Vector3(cos,0,-sin);
 if((keys.e||button(2))&&me.grab<=0&&me.monster){
  me.grab=.7;const d=dummies.find(d=>{const v=d.holder.position.clone().sub(new T.Vector3(me.x,me.y,me.z));return d.holder.visible&&v.length()<3&&v.normalize().dot(forward)>.5;});me.target=d;
 }
 const before=me.grab;me.grab-=dt;
 if(before>.35&&me.grab<=.35&&me.target){
  const d=me.target,parts=['Gilla_ArmL','Gilla_ArmR','Gilla_Head'],part=d.holder.getObjectByName(parts[d.hits])??d.holder.getObjectByName(parts[d.hits]?.replace('_',''));
  splash(d.holder.position.clone().add(new T.Vector3(0,1.1,0)));
  if(part){scene.attach(part);flying.push({o:part,v:right.clone().multiplyScalar((d.hits%2?1:-1)*3).add(new T.Vector3(0,3,0))});}
  if(++d.hits>=3){d.holder.visible=false;setTimeout(()=>{d.gone=true;},0);}
 }
 for(const p of flying){p.v.y-=9*dt;p.o.position.addScaledVector(p.v,dt);if(p.o.position.y<.15){p.o.position.y=.15;p.v.set(0,0,0);}else p.o.rotation.x+=5*dt;}
 for(let i=bursts.length-1;i>=0;i--){const b=bursts[i];b.mixer.update(dt);if((b.life-=dt)<=0){scene.remove(b.holder);bursts.splice(i,1);}}
 if(grinner){
  if(me.monster){Object.assign(fake.pos,{x:me.x,y:me.y,z:me.z});fake.yaw=me.yaw;}
  fake.speed=me.monster?Math.hypot(f,r)*speed:0;fake.elapsed=time;fake.jump=slit?{kind:'squeeze'}:null;
  grinner.update(fake,dt);
  const head=grinner.group.getObjectByName('head');if(head)head.scale.setScalar(me.monster?.001:1);
  if(me.monster){
   // Your own long arms, in view; they lunge when you grab.
   const lunge=me.grab>0?Math.sin(Math.PI*(1-me.grab/.7)):0;
   grinner.reach([-1,1].map(s=>camera.position.clone().addScaledVector(forward,.75+lunge*.9).addScaledVector(right,s*(.48-lunge*.25)).add(new T.Vector3(0,-.55+lunge*.2,0))),lunge,lunge*.3);
  }
 }
 ring.material.color.setHSL(0,1,.45+.2*Math.sin(time*4));
 renderer.render(scene,camera);
});
