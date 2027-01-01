import {createBackroomsView} from './backrooms-view.js?v=3';
import {RISE,HEIGHT} from './wide-halls-core.js?v=2';
import {hallFixture,tubeLevel} from './halls-atmosphere-core.js?v=1';
export function createWideHallsView(T,scene,world,renderer){
 scene.background=new T.Color('#77744c');scene.fog=new T.FogExp2('#77744c',.012);
 scene.add(new T.HemisphereLight('#fff1c5','#79704b',1.19));
 const light=new T.DirectionalLight('#fff1ce',.18);light.position.set(-2,9,3);scene.add(light);
 const mat=(color,roughness=.83,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const wood=mat('#7f6746'),woodLight=mat('#a68c62'),darkWood=mat('#554a32'),metal=mat('#565e57',.63,.25),cream=mat('#bab699'),dark=mat('#4e5147'),paper=mat('#d5cc9b'),boxMat=mat('#9a8259'),screen=mat('#2b302c',.47),fabric=[mat('#737c64'),mat('#527a75'),mat('#8c7462')],cushion=[mat('#858d72'),mat('#658b86'),mat('#a08872')],wall=mat('#938f57');
 const unit=new T.BoxGeometry(1,1,1),round=new T.CylinderGeometry(1,1,1,8),sphere=new T.SphereGeometry(1,10,8);
 const bodyGroups=[],floorViews=[];
 // Stationary, soft contact shadows keep furniture grounded without a
 // power-hungry real-time shadow map on an iPad.
 const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),gradient=ctx.createRadialGradient(32,32,5,32,32,31);gradient.addColorStop(0,'rgba(255,255,255,.93)');gradient.addColorStop(.58,'rgba(255,255,255,.58)');gradient.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
 const shadowTexture=new T.CanvasTexture(c),shadowGeo=new T.PlaneGeometry(1,1),shadowMat=new T.MeshBasicMaterial({map:shadowTexture,color:'#28251b',transparent:true,opacity:.48,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const lamps=Array.from({length:3},()=>{const light=new T.PointLight('#fff0c9',0,11,2);scene.add(light);return {light,fixture:null};});let selected=[],lastSelect=-Infinity,lastUpdate=0,ambient={distance:12,light:.8,pan:0};

 function batch(group){const meshes=new Map(),tmp=new T.Object3D();function add(geo,m,x,y,z,w,h,d,ry=0,rx=0,rz=0){
   const k=geo.uuid+m.uuid;if(!meshes.has(k))meshes.set(k,{geo,m,items:[]});tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(rx,ry,rz,'YXZ');tmp.updateMatrix();meshes.get(k).items.push(tmp.matrix.clone());
  }
  function flush(){for(const {geo,m,items} of meshes.values()){const im=new T.InstancedMesh(geo,m,items.length);items.forEach((a,i)=>im.setMatrixAt(i,a));im.instanceMatrix.needsUpdate=true;im.computeBoundingSphere();group.add(im);}meshes.clear();}
  return {add,flush};
 }
 function furnish(group,items){
  const b=batch(group);
  for(const f of items){const ca=Math.cos(f.angle),sa=Math.sin(f.angle),s=f.scale,c=f.color%3;
   const item=(geo,x,y,z,w,h,d,m,ry=0,rx=0,rz=0)=>b.add(geo,m,f.x+(x*ca+z*sa)*s,y*s,f.z+(-x*sa+z*ca)*s,w*s,h*s,d*s,f.angle+ry,rx,rz);
   const box=(x,y,z,w,h,d,m,ry=0,rx=0,rz=0)=>item(unit,x,y,z,w,h,d,m,ry,rx,rz);
   b.add(shadowGeo,shadowMat,f.x,.012,f.z,f.baseW*s*1.43,f.baseD*s*1.65,1,f.angle,-Math.PI/2);
   const cyl=(x,y,z,r,h,m)=>item(round,x,y,z,r,h,r,m);
   const legs=(w,d,h,m=metal)=>{for(const x of [-w/2+.065,w/2-.065])for(const z of [-d/2+.065,d/2-.065])box(x,h/2,z,.055,h,.055,m);};
   if(f.shape==='chair'){
    // A low upholstered seat, gently raked back, separate legs and frame.
    legs(.49,.49,.46);box(0,.47,0,.48,.095,.47,cushion[c]);box(0,.515,-.01,.43,.048,.40,fabric[c]);
    box(-.18,.71,.225,.043,.49,.046,metal,0,-.09);box(.18,.71,.225,.043,.49,.046,metal,0,-.09);
    box(0,.79,.242,.45,.33,.085,fabric[c],0,-.10);box(0,.79,.20,.40,.28,.029,cushion[c],0,-.10);
   }else if(f.shape==='desk'||f.shape==='table'||f.shape==='counter'){
    const w=f.shape==='desk'?1.65:f.shape==='counter'?2.4:2.20,d=f.shape==='table'?1.05:.78,h=f.shape==='counter'?1.05:.77;
    legs(w,d,h-.09,f.shape==='desk'?darkWood:metal);box(0,h,0,w,.09,d,woodLight);box(0,h-.115,0,w-.12,.15,d-.14,wood);
    if(f.shape==='desk'){box(w*.32,.40,.05,.42,.62,d*.8,wood);for(let i=0;i<3;i++)box(w*.32,.24+i*.17,-d*.36,.26,.035,.026,darkWood);
     box(-.28,h+.10,.17,.34,.025,.28,cream);box(-.28,h+.30,.18,.44,.33,.06,screen);box(-.28,h+.30,.137,.39,.28,.016,dark);box(-.28,h+.225,.18,.06,.18,.06,metal);box(-.28,h+.045,-.11,.35,.024,.14,cream);
    }else if(f.shape==='table'){box(-.35,h+.055,.08,.26,.035,.22,paper,.18);box(.24,h+.047,-.10,.31,.025,.22,woodLight,-.20);}
    else{box(0,.52,.24,w-.1,.98,.26,wood);box(-.55,h+.08,.08,.34,.08,.25,paper);}
   }else if(f.shape==='sofa'||f.shape==='bench'){
    const w=f.shape==='sofa'?2.2:1.58,d=f.shape==='sofa'?.88:.55;
    legs(w-.12,d-.08,.22,darkWood);box(0,.31,0,w-.08,.26,d-.08,fabric[c]);
    for(const x of [-w/4,w/4])box(x,.51,-.035,w/2-.10,.15,d-.14,cushion[c]);
    if(f.shape==='sofa'){box(0,.78,.34,w-.12,.50,.18,fabric[c],0,-.08);
     for(const x of [-w/4,w/4])box(x,.79,.25,w/2-.09,.39,.10,cushion[c],0,-.08);
     for(const x of [-w/2+.11,w/2-.11])box(x,.60,0,.20,.28,d-.05,fabric[c]);}
   }else if(f.shape==='cabinet'){
    box(0,.87,0,.78,1.74,.50,cream);box(0,.88,-.257,.73,1.65,.038,dark);
    for(let y=.28;y<1.65;y+=.40){box(0,y,-.28,.70,.36,.043,cream);box(0,y+.08,-.31,.23,.03,.035,metal);}
   }else if(f.shape==='shelf'){
    for(let x of [-.73,.73])for(let z of [-.19,.19])box(x,.95,z,.045,1.90,.045,metal);
    for(let y=.13;y<1.92;y+=.42){box(0,y,0,1.52,.04,.49,metal);
     if((Math.round(y*10)+c)%2===0){box(-.39,y+.15,0,.43,.27,.36,boxMat);box(.26,y+.12,.04,.51,.21,.34,woodLight);box(-.39,y+.285,0,.44,.025,.37,woodLight);}
    }
   }else if(f.shape==='cart'){
    legs(.72,.48,.79);for(let y of [.22,.64]){box(0,y,0,.80,.05,.56,metal);box(0,y+.045,0,.76,.04,.51,cream);}
    for(let x of [-.30,.30])for(let z of [-.21,.21])item(round,x,.075,z,.07,.055,.07,dark,0,Math.PI/2);box(0,.82,.24,.76,.055,.055,metal);
   }else if(f.shape==='boxes'){
    box(0,.23,0,.79,.46,.76,boxMat);box(.05,.63,.06,.56,.34,.49,woodLight);box(.04,.80,.06,.58,.018,.50,wood);box(0,.46,0,.80,.017,.77,wood);box(-.18,.60,-.20,.13,.10,.01,paper);
   }else if(f.shape==='plant'){
    cyl(0,.24,0,.22,.48,wood);cyl(0,.48,0,.24,.045,dark);box(0,.78,0,.035,.64,.035,darkWood);
    for(let i=0;i<7;i++){const a=i*Math.PI*2/7;item(sphere,Math.sin(a)*.16,.90+(i%3)*.10,Math.cos(a)*.16,.19,.30,.085,fabric[0],a,.35);}
   }
  }
  b.flush();
 }
 for(let i=0;i<2;i++){
  const group=new T.Group();group.position.y=i*RISE;scene.add(group);bodyGroups.push(group);
  const floor=world.floors[i],atmosphere=floor.fixtures.map((f,j)=>hallFixture(f,j,floor.side,i));
  floorViews.push(createBackroomsView(T,group,floor,renderer,{lighting:false,floorHoles:i===1?world.stairs:[],ceilingHoles:i===0?world.stairs:[],atmosphere}));
  furnish(group,world.floors[i].furniture);
 }
 // Real treads, matching invisible traversal slope, side rails and guarded
 // opening on the upper floor. This structure joins the two levels in 3D.
 const stairs=new T.Group();scene.add(stairs);const b=batch(stairs);
 function beam(a,c,width,m){const dx=c.x-a.x,dy=c.y-a.y,dz=c.z-a.z,L=Math.hypot(dx,dy,dz);const o=new T.Mesh(new T.BoxGeometry(width,L,width),m);
  o.position.set((a.x+c.x)/2,(a.y+c.y)/2,(a.z+c.z)/2);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx/L,dy/L,dz/L));stairs.add(o);
 }
 for(const s of world.stairs){
  const steps=Math.ceil(RISE/.18),len=Math.abs(s.z1-s.z0),depth=len/steps,sign=Math.sign(s.z1-s.z0);
  for(let i=0;i<steps;i++){
   const y=(i+1)*RISE/steps,z=s.z0+sign*(i+.5)*depth;
   b.add(unit,darkWood,s.x,y/2,z,s.w-.2,y,depth+.012);
   b.add(unit,woodLight,s.x,y-.026,z,s.w-.13,.052,depth+.018);
   b.add(unit,wood,s.x,y-.055,z-sign*(depth/2-.027),s.w-.12,.06,.065);
  }
  for(const side of [-1,1]){
   const x=s.x+side*(s.w/2-.075);
   for(let i=0;i<=steps;i+=4){const t=i/steps,y=t*RISE,z=s.z0+(s.z1-s.z0)*t;b.add(unit,metal,x,y+.53,z,.075,1.06,.075);}
   b.add(unit,metal,x,RISE+.53,s.z1,.075,1.06,.075);
   beam({x,y:1.06,z:s.z0},{x,y:RISE+1.06,z:s.z1},.075,wood);
   beam({x,y:.53,z:s.z0},{x,y:RISE+.53,z:s.z1},.045,metal);
   // These guardrails stand at the edges of the actual upper floor opening.
   const gx=s.x+side*(s.w/2+.04);
   for(let i=0;i<=5;i++)b.add(unit,metal,gx,RISE+.53,s.z0+(s.z1-s.z0)*i/5,.074,1.06,.074);
   beam({x:gx,y:RISE+1.05,z:s.z0},{x:gx,y:RISE+1.05,z:s.z1},.065,wood);
   beam({x:gx,y:RISE+.55,z:s.z0},{x:gx,y:RISE+.55,z:s.z1},.045,metal);
   // Exposed concrete slab edge between lower suspended ceiling/upper carpet.
   b.add(unit,wall,gx,(HEIGHT+RISE)/2,(s.z0+s.z1)/2,.13,RISE-HEIGHT,len);
  }
  // Guard lower end at upper level, keeping the top landing open.
  for(let i=0;i<=3;i++)b.add(unit,metal,s.minX+s.w*i/3,RISE+.53,s.z0,.072,1.06,.075);
  beam({x:s.minX,y:RISE+1.05,z:s.z0},{x:s.maxX,y:RISE+1.05,z:s.z0},.07,wood);
  beam({x:s.minX,y:RISE+.55,z:s.z0},{x:s.maxX,y:RISE+.55,z:s.z0},.045,metal);
  for(const z of [s.z0,s.z1])b.add(unit,wall,s.x,(HEIGHT+RISE)/2,z,s.w,RISE-HEIGHT,.13);
 }
 b.flush();
 function update(pos,t=0,flicker=true,yaw=0){
  const seconds=t/1000,dt=Math.max(0,Math.min(.10,seconds-lastUpdate));lastUpdate=seconds;
  const near=world.stairs.some(s=>Math.hypot(pos.x-s.x,pos.z-(s.z0+s.z1)/2)<16)||!!world.nav.stair;
  for(let i=0;i<2;i++){bodyGroups[i].visible=near||world.nav.level===i;if(bodyGroups[i].visible)floorViews[i].updateTubes(seconds,flicker);}stairs.visible=near;
  // A small reused light pool illuminates the player and nearby surfaces.
  // Restrict the selection to the active floor, not through solid walls.
  if(seconds-lastSelect>.16||selected.some(f=>f.level!==world.nav.level)){
   lastSelect=seconds;const level=world.nav.level,floor=world.floors[level];
   selected=floorViews[level].visibleFixtures.map(f=>({...f,level,d:Math.hypot(f.x-pos.x,f.z-pos.z)})).filter(f=>f.d<12&&(!world.nav.stair?floor.line(pos,f,.025):true)).sort((a,b)=>a.d-b.d).slice(0,3);
  }
  for(const slot of lamps)if(slot.fixture&&!selected.some(f=>f.id===slot.fixture.id))slot.fixture=null;
  for(const f of selected)if(!lamps.some(slot=>slot.fixture?.id===f.id)){const slot=lamps.find(s=>!s.fixture);if(slot){slot.fixture=f;slot.light.intensity=0;slot.light.position.set(f.x,f.level*RISE+HEIGHT-.18,f.z);}}
  for(const slot of lamps){const f=slot.fixture,d=f?Math.hypot(f.x-pos.x,f.z-pos.z):12;
   const target=f?32*tubeLevel(f,seconds,flicker)*Math.max(0,Math.min(1,(11-d)/3)):0;
   slot.light.intensity+=(target-slot.light.intensity)*(1-Math.exp(-Math.max(dt,.008)*6));
  }
  const closest=selected[0];if(closest){const dx=closest.x-pos.x,dz=closest.z-pos.z,distance=Math.hypot(dx,dz);ambient={distance,light:tubeLevel(closest,seconds,flicker),pan:Math.max(-1,Math.min(1,(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(distance,1)))};}
  else ambient={distance:12,light:.6,pan:0};return ambient;
 }
 return {update,groups:bodyGroups};
}
