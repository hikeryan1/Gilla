import {MAP,TILE,SIDE,cell,walkable,RELAYS,NOTES,SUPPLIES,EXIT,CLIMB_PANEL,powerCount} from './relay-core.js?v=2';
// Procedural original 3D station: instanced architectural geometry,
// compact prop meshes, textured surfaces and a small moving light budget.
export function createRelayView(T,scene){
 const V=(x,y,z)=>new T.Vector3(x,y,z),M=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.84,...extra});
 const L=(color,extra={})=>new T.MeshLambertMaterial({color,...extra});
 let rnd=117;const random=()=>((rnd=Math.imul(rnd,1664525)+1013904223|0)>>>0)/4294967296;
 function texture(base,kind){
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.fillStyle=base;g.fillRect(0,0,256,256);
  for(let i=0;i<4200;i++){const a=random();g.fillStyle=a>.5?'rgba(240,240,225,.028)':'rgba(10,14,18,.055)';const w=1+random()*9;g.fillRect(random()*256,random()*256,w,1+random()*5);}
  if(kind==='floor'){
   g.strokeStyle='#202d2d';g.lineWidth=4;g.strokeRect(1,1,254,254);g.strokeStyle='rgba(236,241,222,.12)';g.lineWidth=1;g.strokeRect(5,5,246,246);
   for(let i=0;i<12;i++){g.fillStyle='rgba(12,18,14,.15)';g.fillRect(random()*256,random()*256,random()*39+5,1);}
  }else{
   g.strokeStyle='rgba(0,0,0,.2)';g.lineWidth=2;g.strokeRect(1,1,254,254);
   for(let i=0;i<7;i++){g.fillStyle='rgba(42,39,27,.08)';g.fillRect(random()*256,0,1+random()*10,random()*256);}
  }
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2;return tex;
 }
 const concrete=L('#d4d0b4',{map:texture('#a5aa9e','wall')}),wallCool=L('#a0b5b6',{map:texture('#8a9d9f','wall')}),archive=L('#ddc8a0',{map:texture('#a9a196','wall')}),
 floor=L('#a2b5ad',{map:texture('#6d7b77','floor')}),ceiling=L('#66716e'),metal=L('#465653'),dark=L('#242d30'),edge=L('#8b9b96'),pipe=L('#5e8b85'),warning=L('#e5af4f'),strip=L('#d5d6b9'),black=L('#141a1d'),glass=M('#406769',{metalness:.3,roughness:.38}),
 lightMat=M('#d8f2e6',{emissive:'#d5f5ed',emissiveIntensity:.70}),redLamp=M('#ed7957',{emissive:'#f13519',emissiveIntensity:1.2}),greenLamp=M('#73f7ba',{emissive:'#27d48c',emissiveIntensity:1.3});
 const unit=new T.BoxGeometry(1,1,1),batches=new Map(),object=new T.Object3D();
 function batch(mat,x,y,z,w,h,d,ry=0){let list=batches.get(mat);if(!list)batches.set(mat,list=[]);list.push({x,y,z,w,h,d,ry});}
 function meshBox(parent,x,y,z,w,h,d,mat){const m=new T.Mesh(unit,mat);m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;}
 function label(parent,caption,sub,x,y,z,w=2.0,h=.55,rot=0,accent='#b5dfd3'){
  const c=document.createElement('canvas');c.width=512;c.height=192;const g=c.getContext('2d');
  g.fillStyle='#152327';g.fillRect(0,0,512,192);g.fillStyle=accent;g.fillRect(0,0,14,192);g.fillRect(30,144,448,2);
  g.fillStyle='#edf1e4';g.font='bold 38px system-ui';g.textBaseline='middle';g.fillText(caption,32,66);
  g.fillStyle=accent;g.font='24px system-ui';g.fillText(sub,32,113);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));m.position.set(x,y,z);m.rotation.y=rot;parent.add(m);return m;
 }
 scene.background=new T.Color('#101c1c');scene.fog=new T.Fog('#172522',12,34);
 const ambient=new T.HemisphereLight('#dce9df','#42483f',1.20);scene.add(ambient);
 const sun=new T.DirectionalLight('#d6e9d9',.30);sun.position.set(-4,8,3);scene.add(sun);
 const fixtures=[],wHeight=3.65;
 for(let r=0;r<SIDE;r++)for(let c=0;c<SIDE;c++){
  if(!walkable(c,r))continue;
  const p=cell(c,r),{x,z}=p;
  batch(floor,x,-.065,z,TILE,.13,TILE);batch(ceiling,x,wHeight+.08,z,TILE,.16,TILE);
  // Each accessible boundary is one architectural module, with lower
  // protective steel, panel seam, light cable and a ceiling support rail.
  const material=r<=3&&c<7?archive:c<7&&r>4?wallCool:concrete;
  for(const [dc,dr] of [[0,-1],[1,0],[0,1],[-1,0]]){
   if(walkable(c+dc,r+dr))continue;
   const xx=x+dc*(TILE/2+.04),zz=z+dr*(TILE/2+.04),rot=dc?Math.PI/2:0;
   batch(material,xx,wHeight/2,zz,TILE+.07,wHeight,.18,rot);
   batch(metal,xx-dc*.105,.72,zz-dr*.105,TILE,.98,.055,rot);
   batch(edge,xx-dc*.14,1.24,zz-dr*.14,TILE,.065,.065,rot);
   batch(dark,xx-dc*.12,.10,zz-dr*.12,TILE,.20,.07,rot);
   batch(pipe,xx-dc*.19,3.17,zz-dr*.19,TILE,.08,.10,rot);
   batch(dark,xx-dc*.15,3.50,zz-dr*.15,TILE,.16,.20,rot);
  }
  if((r+c)%3===0){
   batch(dark,x,3.56,z,1.65,.12,.39);batch(lightMat,x,3.47,z,1.39,.06,.18);fixtures.push({x,z,y:3.22,zone:r<=3&&c<7?'amber':r>4&&r<10&&c<7?'cyan':r>4&&r<10&&c>=7?'violet':null});
  }
  if((r+c)%5===0){batch(metal,x,3.34,z,2.93,.15,.17);batch(pipe,x+.7,3.42,z,.10,.1,2.95);}
  if(r===11||r===3){
   batch(strip,x-.98,.009,z,.065,.01,2.6);
   batch(strip,x+.98,.009,z,.065,.01,2.6);
  }
 }
 // Reusable architectural props placed off the main running lanes.
 function propBox(x,z,rot,dx,y,dz,w,h,d,mat){
  batch(mat,x+Math.cos(rot)*dx+Math.sin(rot)*dz,y,z-Math.sin(rot)*dx+Math.cos(rot)*dz,w,h,d,rot);
 }
 function locker(x,z,rot=0){
  const part=(dx,y,dz,w,h,d,mat)=>propBox(x,z,rot,dx,y,dz,w,h,d,mat);
  part(0,1.01,0,.92,2.02,.48,metal);
  for(const dx of [-.225,.225]){
   part(dx,1.02,.25,.425,1.90,.035,edge);
   for(let i=0;i<4;i++)part(dx,1.66-i*.052,.273,.25,.022,.025,dark);
   part(dx+.12,.91,.29,.04,.24,.045,dark);
  }
 }
 function crate(x,z,rot=0){
  const part=(dx,y,dz,w,h,d,mat)=>propBox(x,z,rot,dx,y,dz,w,h,d,mat);
  part(0,.32,0,.8,.64,.68,metal);part(0,.66,0,.84,.07,.72,edge);
  for(const dx of [-.23,.23])part(dx,.34,.35,.09,.6,.029,dark);
  part(0,.36,.37,.26,.10,.025,warning);
 }
 for(const [c,r] of [[1,1],[1,2],[5,2],[7,2],[13,1],[13,3],[1,5],[1,7],[1,8],[5,9],[13,5],[13,8],[7,9],[1,13],[13,13]]){const p=cell(c,r);locker(p.x-1.05,p.z+.9,-Math.PI/2);}
 for(const [c,r] of [[2,1],[4,1],[8,1],[11,2],[2,5],[3,7],[4,8],[9,5],[12,8],[8,9],[2,12],[12,12]]){const p=cell(c,r);crate(p.x+.95,p.z+.95,.08);}
 // Distinct equipment in each wing, built out of instanced static parts.
 // The racks are arranged along tile edges, leaving the central lanes open.
 const amberPaint=L('#cfa361'),coolPaint=L('#6aa6a7'),violetPaint=L('#9e90bd'),tinyGreen=L('#6fbc9b',{emissive:'#367c5d',emissiveIntensity:.45});
 function rack(x,z,rot=0){
  const part=(dx,y,dz,w,h,d,mat)=>propBox(x,z,rot,dx,y,dz,w,h,d,mat);
  for(const dx of [-.50,.50])for(const dz of [-.19,.19])part(dx,1.12,dz,.055,2.24,.055,edge);
  for(let i=0;i<4;i++){
   const yy=.22+i*.53;part(0,yy,0,1.10,.07,.45,metal);
   for(let k=0;k<3;k++){const xx=-.34+k*.34;part(xx,yy+.14,0,.27,.24,.33,i%2?dark:archive);part(xx,yy+.17,.18,.14,.045,.01,amberPaint);}
  }
 }
 function coolingUnit(x,z,rot=0){
  const part=(dx,y,dz,w,h,d,mat)=>propBox(x,z,rot,dx,y,dz,w,h,d,mat);
  part(0,1.03,0,.95,2.06,.57,metal);part(0,.91,.31,.73,1.18,.035,dark);
  for(let i=0;i<9;i++)part(0,.42+i*.112,.34,.65,.048,.032,edge);
  part(0,1.67,.32,.70,.18,.035,coolPaint);
  for(const xx of [-.23,0,.23])part(xx,1.84,.32,.12,.10,.035,tinyGreen);
  part(-.28,2.28,0,.11,.44,.16,pipe);part(.30,2.28,0,.11,.44,.16,pipe);
 }
 function server(x,z,rot=0){
  const part=(dx,y,dz,w,h,d,mat)=>propBox(x,z,rot,dx,y,dz,w,h,d,mat);
  part(0,1.11,0,.74,2.22,.53,dark);
  for(let i=0;i<7;i++){const y=.25+i*.255;part(0,y,.28,.66,.20,.035,metal);part(-.22,y,.306,.17,.035,.028,violetPaint);part(.22,y,.310,.035,.035,.024,tinyGreen);}
  part(0,2.20,0,.76,.07,.55,edge);
 }
 for(const [c,r] of [[2,1],[3,1],[4,1],[2,3],[4,3]]){const p=cell(c,r);rack(p.x,p.z-.99,0);}
 for(const [c,r] of [[2,6],[2,8],[4,5],[5,6],[5,8]]){const p=cell(c,r);coolingUnit(p.x+.99,p.z,-Math.PI/2);}
 for(const [c,r] of [[8,5],[8,7],[8,8],[12,5],[12,7],[12,9]]){const p=cell(c,r);server(p.x-.99,p.z,Math.PI/2);}
 // Affixed wall-direction strips make each wing recognisable even with the
 // small mobile field of view; the map remains the primary navigation aid.
 for(const [c,r,mat] of [[3,4,amberPaint],[3,5,coolPaint],[3,10,coolPaint],[7,10,violetPaint],[11,10,violetPaint],[9,4,violetPaint]]){
  const p=cell(c,r);batch(mat,p.x,.009,p.z,1.2,.012,.08);batch(mat,p.x,.014,p.z+.20,.10,.015,.48);
 }
 // Arrival signage and wing markers are physical in-world meshes.
 const signs=[
  ['RELAY STATION','RESTORE THREE SIGNALS',cell(7,12),2.72,'#e5cc87'],
  ['COOLING WING','B · SERVICE RELAY',cell(3,11),2.75,'#5ed9d8'],
  ['SIGNAL WING','C · TRANSMISSION',cell(11,11),2.75,'#baa2f4'],
  ['ARCHIVE','A · ANALOG STORAGE',cell(3,4),2.78,'#e9b56b'],
  ['EXIT GALLERY','EMERGENCY ACCESS',cell(9,3),2.79,'#a9e7b4']
 ];
 for(const [title,sub,p,y,a] of signs){meshBox(scene,p.x,y+.02,p.z-.27,2.45,.67,.12,dark);for(const off of [-.90,.90])meshBox(scene,p.x+off,(y+3.65)/2+.14,p.z-.27,.035,Math.max(.08,3.65-y-.28),.035,edge);label(scene,title,sub,p.x,y+.02,p.z-.20,2.35,.64,0,a);}
 // Instancing keeps the hundreds of architectural pieces to a few draws.
 for(const [mat,list] of batches){const m=new T.InstancedMesh(unit,mat,list.length);for(let i=0;i<list.length;i++){const o=list[i];object.position.set(o.x,o.y,o.z);object.scale.set(o.w,o.h,o.d);object.rotation.set(0,o.ry,0);object.updateMatrix();m.setMatrixAt(i,object.matrix);}m.computeBoundingSphere();scene.add(m);}
 function cellMesh(color){
  const p=new T.Group(),mat=M(color,{emissive:color,emissiveIntensity:.46,metalness:.33});
  meshBox(p,0,0,0,.34,.32,.45,dark);
  meshBox(p,0,0,0,.29,.25,.37,mat);
  for(const zz of [-.245,.245])meshBox(p,0,0,zz,.28,.24,.07,edge);
  for(const xx of [-.108,0,.108])meshBox(p,xx,.14,0,.035,.025,.29,strip);
  return p;
 }
 const itemMeshes={},socketMeshes={};
 for(const r of RELAYS){
  // Storage shelf (low, open, and clearly marked) and matching relay console.
  const f=r.fuse,p=r.socket,mat=M(r.color,{emissive:r.color,emissiveIntensity:.19});
  meshBox(scene,f.x,.38,f.z,.63,.76,.72,metal);meshBox(scene,f.x,.79,f.z,.78,.06,.8,edge);
  meshBox(scene,f.x,.46,f.z+.366,.24,.11,.02,mat);
  const item=cellMesh(r.color);item.position.set(f.x,f.y,f.z);scene.add(item);itemMeshes[r.id]=item;
  const consoleGroup=new T.Group();consoleGroup.position.set(p.x,0,p.z);scene.add(consoleGroup);
  meshBox(consoleGroup,0,.58,0,.81,1.16,.65,metal);meshBox(consoleGroup,0,1.14,0,.95,.10,.78,edge);
  meshBox(consoleGroup,0,.80,.34,.62,.45,.029,black);
  meshBox(consoleGroup,0,1.30,-.22,.88,.40,.11,dark);
  const lamp=meshBox(consoleGroup,0,1.36,-.15,.65,.15,.028,redLamp);
  meshBox(consoleGroup,0,1.08,.25,.42,.065,.28,mat);
  const installed=cellMesh(r.color);installed.position.set(0,1.21,.25);installed.scale.setScalar(.72);installed.visible=false;consoleGroup.add(installed);
  label(consoleGroup,r.label.toUpperCase(),'MATCH CELL',0,.77,.367,.58,.36,0,r.color);
  socketMeshes[r.id]={lamp,installed};
  label(scene,r.label.toUpperCase(),'RELAY CONSOLE',p.x,2.45,p.z-.28,1.80,.53,0,r.color);
 }
 const supplyMeshes={};
 for(const u of SUPPLIES){
  meshBox(scene,u.x,.36,u.z,.46,.72,.45,metal);meshBox(scene,u.x,.74,u.z,.50,.06,.49,edge);
  const group=new T.Group();group.position.set(u.x,u.y,u.z);scene.add(group);
  meshBox(group,0,0,0,.26,.20,.26,dark);meshBox(group,0,.11,0,.18,.045,.18,greenLamp);
  label(group,'SIGNAL','BEACON',0,.02,.142,.25,.16,0,'#82d5b0');supplyMeshes[u.id]=group;
 }
 const notesMeshes={};
 for(const n of NOTES){
  const p=new T.Group();p.position.set(n.x,n.y,n.z);scene.add(p);p.rotation.x=-.10;
  if(n.id!=='log3'){meshBox(scene,n.x,.40,n.z,.48,.80,.45,metal);meshBox(scene,n.x,.83,n.z,.53,.065,.50,edge);}
  meshBox(p,0,0,0,.42,.30,.035,edge);label(p,'SHIFT LOG',n.id.slice(-1)+'/3',0,0,.023,.39,.27,0,'#e7d29e');
  notesMeshes[n.id]=p;
 }
 // A climbable maintenance wall and upper lookout, only on the marked surface.
 const rail=CLIMB_PANEL;
 meshBox(scene,rail.x,1.75,rail.z-.035,1.62,3.5,.10,metal);
 for(let i=0;i<8;i++)meshBox(scene,rail.x,.26+i*.41,rail.z+.12,1.38,.085,.085,edge);
 for(const x of [-.68,.68])meshBox(scene,rail.x+x,1.75,rail.z+.10,.08,3.4,.10,warning);
 label(scene,'MAINTENANCE','CLIMB · SHIFT LOG',rail.x,3.38,rail.z+.18,1.58,.45,0,'#edc26d');
 // Visible emergency gate with a status display.
 const door=new T.Group();door.position.set(EXIT.x,0,EXIT.z-1.28);scene.add(door);
 const leftDoor=meshBox(door,-.48,1.35,0,.95,2.7,.19,metal),rightDoor=meshBox(door,.48,1.35,0,.95,2.7,.19,metal);
 meshBox(door,-1.04,1.48,0,.13,2.95,.34,dark);meshBox(door,1.04,1.48,0,.13,2.95,.34,dark);
 const doorLamp=meshBox(door,0,2.84,.12,1.65,.13,.05,redLamp);
 label(scene,'EMERGENCY EXIT','3 RELAYS REQUIRED',EXIT.x,3.28,EXIT.z-1.16,2.25,.52,0,'#e9c583');
 // The sentinel is an original hovering machine, rather than a humanoid.
 const enemy=new T.Group(),bodyMat=M('#242f36',{metalness:.48,roughness:.46}),eyeMat=M('#f6a96b',{emissive:'#f46d32',emissiveIntensity:1.5});
 scene.add(enemy);enemy.visible=false;
 const hub=new T.Mesh(new T.OctahedronGeometry(.46),bodyMat);hub.scale.set(.9,1.30,.85);enemy.add(hub);
 const lens=new T.Mesh(new T.SphereGeometry(.16,16,10),eyeMat);lens.position.set(0,.07,-.43);lens.scale.z=.50;enemy.add(lens);
 const ring=new T.Mesh(new T.TorusGeometry(.62,.043,8,32),edge);ring.rotation.x=Math.PI/2;enemy.add(ring);
 const gyroscope=new T.Mesh(new T.TorusGeometry(.73,.026,7,32),pipe);gyroscope.rotation.z=.66;enemy.add(gyroscope);
 for(let i=0;i<3;i++){const a=i*Math.PI*2/3;const l=new T.Mesh(new T.BoxGeometry(.19,.36,.21),bodyMat);l.position.set(Math.cos(a)*.70,-.20,Math.sin(a)*.70);l.rotation.y=-a;enemy.add(l);}
 const sensorLight=new T.PointLight('#e79657',2.3,4.0,2);sensorLight.position.set(0,.1,-.4);enemy.add(sensorLight);
 const beacon=new T.Group();scene.add(beacon);beacon.visible=false;
 meshBox(beacon,0,.10,0,.26,.19,.26,dark);meshBox(beacon,0,.20,0,.15,.04,.15,greenLamp);
 const pulse=new T.Mesh(new T.RingGeometry(.36,.39,40),new T.MeshBasicMaterial({color:'#65d9c3',transparent:true,opacity:.7,side:T.DoubleSide,depthWrite:false}));pulse.rotation.x=-Math.PI/2;pulse.position.y=.015;beacon.add(pulse);
 const points=[],lightTargets=[];for(let i=0;i<3;i++){const l=new T.PointLight('#dcecd9',10,9,1.75);scene.add(l);points.push(l);lightTargets.push(10);}
 const zoneColors={amber:new T.Color('#efd6ae'),cyan:new T.Color('#badfe1'),violet:new T.Color('#d4caee')},neutralLight=new T.Color('#dcecd9');
 // A subtle floating dust field gives depth to the beam without expensive
 // volumetric effects. It follows the player's neighbourhood, not the lens.
 const dustCount=55,dustOffsets=[],dustArray=new Float32Array(dustCount*3);
 for(let i=0;i<dustCount;i++)dustOffsets.push([random()*12-6,random()*3.1+.25,random()*12-6,random()*6.28]);
 const dustGeo=new T.BufferGeometry();dustGeo.setAttribute('position',new T.BufferAttribute(dustArray,3));
 const dust=new T.Points(dustGeo,new T.PointsMaterial({color:'#c5d4c4',size:.025,opacity:.24,transparent:true,depthWrite:false}));dust.frustumCulled=false;scene.add(dust);
 const flashlight=new T.SpotLight('#f9edc6',24,14,.48,.62,1.50),flashTarget=new T.Object3D();scene.add(flashlight,flashTarget);flashlight.target=flashTarget;flashlight.visible=false;
 let previousLightAt=-Infinity;
 function update(s,player,view,dt,t,heldWrist,flash=false){
  for(const r of RELAYS){
   const item=itemMeshes[r.id],installed=socketMeshes[r.id];
   installed.installed.visible=s.relays[r.id];installed.lamp.material=s.relays[r.id]?greenLamp:redLamp;
   const p=s.items[r.id];
   item.visible=!!p||s.carry===r.id;
   if(p){item.position.set(p.x,p.y,p.z);item.rotation.set(0,Math.sin(t*.0015)*.15,0);}
   else if(s.carry===r.id&&heldWrist){item.position.copy(heldWrist);item.position.y+=.10;item.rotation.set(0,view.yaw,0);}
  }
  for(const n of NOTES)notesMeshes[n.id].visible=!s.notes.includes(n.id);
  for(const u of SUPPLIES)supplyMeshes[u.id].visible=!s.supplies.includes(u.id);
  const open=powerCount(s)===3;doorLamp.material=open?greenLamp:redLamp;
  const shift=open?.98:0;leftDoor.position.x+=( -.48-shift-leftDoor.position.x)*Math.min(1,dt*6);rightDoor.position.x+=(.48+shift-rightDoor.position.x)*Math.min(1,dt*6);
  enemy.visible=s.enemy.mode!=='dormant'&&s.difficulty!=='explore';
  enemy.position.set(s.enemy.pos.x,1.45+Math.sin(t*.0045)*.12,s.enemy.pos.z);enemy.rotation.y=s.enemy.heading;
  ring.rotation.z=t*.0019;gyroscope.rotation.y=t*.00115;lens.material.emissiveIntensity=s.enemy.mode==='search'?2.5:1.25;
  if(s.beacon){
   beacon.visible=true;const a=s.beacon.flight??1,b=s.beacon.from??s.beacon;
   beacon.position.set(b.x+(s.beacon.x-b.x)*a,b.y*(1-a)+4*.38*a*(1-a)+.02,b.z+(s.beacon.z-b.z)*a);
   beacon.rotation.y=a<1?t*.012:0;pulse.visible=a>=1;const f=1+.55*(1+Math.sin(t*.008));pulse.scale.setScalar(f);pulse.material.opacity=.45+.25*Math.sin(t*.008);
  }else beacon.visible=false;
  if(t-previousLightAt>240){previousLightAt=t;const near=fixtures.map(p=>({p,d:Math.hypot(p.x-player.x,p.z-player.z)})).sort((a,b)=>a.d-b.d);
   points.forEach((l,i)=>{const p=near[i]?.p;if(!p){l.visible=false;return;}l.visible=true;l.position.set(p.x,p.y,p.z);l.color.copy(zoneColors[p.zone]??neutralLight);lightTargets[i]=(i===0?13:9)*(p.zone&&s.relays[p.zone]?1.32:1);});}
  points.forEach((l,i)=>{const slowDim=.94+.06*Math.sin(t*.0011+i*1.9);l.intensity+=(lightTargets[i]*slowDim-l.intensity)*Math.min(1,dt*4);});
  ambient.intensity+=(1.12+powerCount(s)*.09-ambient.intensity)*Math.min(1,dt*2);
  // Gentle, non-flashing atmosphere; the flashlight helps identify details.
  for(let i=0;i<dustCount;i++){const a=dustOffsets[i],k=i*3;dustArray[k]=player.x+a[0]+Math.sin(t*.00030+a[3])*.22;dustArray[k+1]=a[1]+Math.sin(t*.00024+a[3])*.12;dustArray[k+2]=player.z+a[2]+Math.cos(t*.00028+a[3])*.24;}
  dustGeo.attributes.position.needsUpdate=true;
  flashlight.visible=flash;
  if(flash){flashlight.position.set(player.x,player.y+1.38,player.z);const cos=Math.cos(view.pitch);flashTarget.position.set(player.x-Math.sin(view.yaw)*cos*9,player.y+1.38+Math.sin(view.pitch)*9,player.z-Math.cos(view.yaw)*cos*9);}
 }
 return {update};
}
