// A clearly artificial, modular, original ape-shaped workshop toy.
// Solid green enamel housings, capped sockets, bands, bolts and indicator
// lights distinguish the display pieces from living anatomy.
export function createWorkshopView(T,scene,workshop){
 const green=new T.MeshStandardMaterial({color:0x527a3c,roughness:.38,metalness:.36}),
 shell=new T.MeshStandardMaterial({color:0x7e9853,roughness:.42,metalness:.25}),
 inset=new T.MeshStandardMaterial({color:0x303935,roughness:.6,metalness:.35}),
 steel=new T.MeshStandardMaterial({color:0x8c9692,roughness:.27,metalness:.8}),
 pale=new T.MeshStandardMaterial({color:0xc5ca97,roughness:.42,metalness:.2}),
 amber=new T.MeshBasicMaterial({color:0xffcc67}),
 eye=new T.MeshBasicMaterial({color:0xa8e9ae}),
 floorMat=new T.MeshStandardMaterial({color:0x626753,roughness:.88}),
 blue=new T.MeshBasicMaterial({color:0x8fdbff,transparent:true,opacity:.78}),
 gold=new T.MeshBasicMaterial({color:0xffdc84,transparent:true,opacity:.78});
 const sphere=new T.SphereGeometry(1,16,12),box=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(1,1,1,16),ring=new T.TorusGeometry(1,.045,6,24);
 const make=(g,geo,mat,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0)=>{
  const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.rotation.set(rx,ry,rz);g.add(m);return m;
 };
 const ball=(g,mat,x,y,z,sx,sy,sz)=>make(g,sphere,mat,x,y,z,sx,sy,sz);
 const cube=(g,mat,x,y,z,sx,sy,sz)=>make(g,box,mat,x,y,z,sx,sy,sz);
 const disc=(g,mat,x,y,z,r,h,rx=0,rz=0)=>make(g,cyl,mat,x,y,z,r,h,r,rx,0,rz);
 const seam=(g,x,y,z,r,rx=0,rz=0)=>make(g,ring,steel,x,y,z,r,r,r,rx,0,rz);
 function drawModule(p,g){
  if(p.kind==='base'){
   // Broad plinth and a manufactured, keyed central connector.
   disc(g,green,0,-.06,0,.31,.46);disc(g,inset,0,-.30,0,.36,.10);
   disc(g,steel,0,.22,0,.24,.08);disc(g,inset,0,.27,0,.18,.08);
   cube(g,amber,0,-.09,.312,.11,.035,.012);
   for(let i=0;i<4;i++)cube(g,steel,Math.cos(i*Math.PI/2)*.24,.267,Math.sin(i*Math.PI/2)*.24,.055,.035,.055);
  }else if(p.kind==='chassis'){
   ball(g,green,0,0,0,.37,.32,.25);ball(g,pale,0,-.025,.196,.22,.20,.075);
   disc(g,steel,0,-.28,0,.245,.071);disc(g,inset,0,-.316,0,.17,.03);
   disc(g,steel,0,.29,0,.15,.075);
   for(const sign of [-1,1]){disc(g,inset,sign*.32,.12,0,.12,.12,0,Math.PI/2);disc(g,steel,sign*.36,.12,0,.087,.066,0,Math.PI/2);}
   for(const x of [-.115,.115])cube(g,steel,x,-.15,.234,.04,.04,.025);
   cube(g,amber,0,.06,.266,.10,.025,.012);
  }else if(p.kind==='sensor'){
   // Round mechanical ape-inspired housing with obvious lens assemblies,
   // circular antenna ears, grille and flat capped plug, never anatomy.
   ball(g,green,0,.012,0,.26,.25,.22);
   ball(g,pale,0,-.035,.17,.19,.145,.078);
   for(const sign of [-1,1]){
    disc(g,steel,sign*.252,.025,0,.10,.078,0,Math.PI/2);
    disc(g,inset,sign*.294,.025,0,.071,.025,0,Math.PI/2);
    disc(g,inset,sign*.098,.055,.194,.075,.045,Math.PI/2);
    disc(g,eye,sign*.098,.055,.222,.041,.015,Math.PI/2);
   }
   cube(g,inset,0,-.105,.233,.18,.05,.025);
   for(let i=-3;i<=3;i++)cube(g,steel,i*.023,-.105,.25,.007,.043,.009);
   disc(g,steel,0,-.235,0,.14,.055);
   disc(g,inset,0,-.267,0,.085,.019);
   cube(g,amber,0,.21,.083,.075,.020,.020);
  }else{
   const sign=p.kind==='leftTool'?-1:1;
   // Long modular tool cartridge, exposed metal coupling and rigid clamp.
   disc(g,inset,-sign*.12,.31,0,.10,.14,0,Math.PI/2);
   disc(g,steel,-sign*.18,.31,0,.075,.055,0,Math.PI/2);
   make(g,cyl,green,0,.14,0,.105,.35,.105,0,0,sign*.18);
   ball(g,steel,sign*.04,-.045,0,.115,.115,.115);
   make(g,cyl,shell,sign*.08,-.19,0,.093,.27,.093,0,0,sign*.22);
   disc(g,steel,sign*.11,-.322,0,.085,.060);
   cube(g,inset,sign*.11,-.395,0,.19,.12,.11);
   for(const a of [-1,1])cube(g,steel,sign*.11+a*.065,-.463,.015,.045,.11,.09);
   cube(g,amber,sign*.067,-.17,.085,.05,.025,.012);
  }
 }
 // Bake meshes with the same material into shared indexed geometries.
 // This keeps the displays inexpensive enough for the mobile renderer.
 const templates=new Map();
 function template(p){
  if(templates.has(p.kind))return templates.get(p.kind);
  const source=new T.Group();drawModule(p,source);
  const buckets=new Map();
  for(const mesh of source.children){
   mesh.updateMatrix();const geo=mesh.geometry.clone().applyMatrix4(mesh.matrix);
   const bucket=buckets.get(mesh.material)??[];bucket.push(geo);buckets.set(mesh.material,bucket);
  }
  const meshes=[];
  for(const [mat,geos] of buckets){
   let count=0,indexCount=0;for(const geo of geos){count+=geo.attributes.position.count;indexCount+=geo.index?.count??geo.attributes.position.count;}
   const position=new Float32Array(count*3),normal=new Float32Array(count*3),ids=new Uint32Array(indexCount);let vOff=0,iOff=0;
   for(const geo of geos){
    position.set(geo.attributes.position.array,vOff*3);normal.set(geo.attributes.normal.array,vOff*3);
    const idx=geo.index?.array,n=idx?.length??geo.attributes.position.count;
    for(let i=0;i<n;i++)ids[iOff+i]=vOff+(idx?idx[i]:i);
    vOff+=geo.attributes.position.count;iOff+=n;geo.dispose();
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(position,3));g.setAttribute('normal',new T.BufferAttribute(normal,3));g.setIndex(new T.BufferAttribute(ids,1));g.computeBoundingSphere();meshes.push([g,mat]);
  }
  templates.set(p.kind,meshes);return meshes;
 }
 const parts=new Map(),pads=new Map();
 for(const st of workshop.stations){
  const plinth=disc(scene,floorMat,st.origin.x,.022,st.origin.z,.86,.038);
  const marker=make(scene,ring,amber,st.origin.x,.047,st.origin.z,.76,.76,.76,Math.PI/2);
  pads.set(st.id,{plinth,marker});
  for(const p of st.parts){
   const g=new T.Group();for(const [geo,mat] of template(p))g.add(new T.Mesh(geo,mat));
   const left=make(g,ring,blue,0,0,0,p.r*1.08,p.r*1.08,p.r*1.08),
     right=make(g,ring,gold,0,0,0,p.r*1.08,p.r*1.08,p.r*1.08);
   left.visible=right.visible=false;scene.add(g);parts.set(p.id,{g,left,right});
  }
 }
 function update(s){
  for(const st of s.stations){
   const m=pads.get(st.id).marker;m.visible=st.resetAt===null||Math.floor(s.clock*4)%2===0;
   for(const p of st.parts){
    const n=parts.get(p.id);n.g.position.set(p.pos.x,p.pos.y,p.pos.z);n.g.rotation.set(0,p.yaw,p.roll,'YXZ');
    n.left.visible=s.targets.left===p.id||s.hold.left===p.id;
    n.right.visible=s.targets.right===p.id||s.hold.right===p.id;
   }
  }
 }
 update(workshop);return{update};
}
