import {tubeLevel} from './halls-atmosphere-core.js?v=1';
// Original generated yellow wallpaper, acoustic grid, worn carpet, and
// baked pools of fluorescent light. Geometry and textures are shared by
// spatial chunks, so the whole maze does not need hundreds of draw calls.
function texture(T,kind,anisotropy){
 const size=kind==='ceiling'?256:512,c=document.createElement('canvas');c.width=c.height=size;
 const g=c.getContext('2d');let n=kind==='wall'?7543:8210;
 const r=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
 const data=g.createImageData(size,size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4,a=r()-.5,b=r()-.5;
  if(kind==='wall'){
   const wave=Math.sin(x*Math.PI/32)*2+Math.sin(x*Math.PI/8)*1.4;
   const paper=140+wave+a*13+b*3;data.data.set([paper+7,paper+3,paper-45,255],i);
  }else if(kind==='floor'){
   const f=140+a*38+b*16+Math.sin(x*2+y*1.2)*4;data.data.set([f+10,f+4,f-36,255],i);
  }else{const d=184+a*12+b*6;data.data.set([d+5,d+3,d-15,255],i);}
 }
 g.putImageData(data,0,0);
 if(kind==='wall'){
  // Fine paper weave, a faint repeated embossed motif and subtle seam.
  for(let i=0;i<23;i++){let x=(i*size/23)|0;g.fillStyle='rgba(74,71,34,.065)';g.fillRect(x,0,1,size);g.fillStyle='rgba(231,222,152,.08)';g.fillRect(x+2,0,1,size);}
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){let x=i*64+32,y=j*64+32;g.strokeStyle='rgba(91,85,46,.065)';g.beginPath();g.ellipse(x,y,8,21,0,0,Math.PI*2);g.stroke();}
 }else if(kind==='floor'){
  for(let i=0;i<15500;i++){g.fillStyle=r()<.5?'rgba(64,62,30,.10)':'rgba(218,207,128,.11)';g.fillRect(r()*size,r()*size,1+r()*2,1+r());}
 }else{
  g.fillStyle='#7d7c61';g.fillRect(0,0,size,3);g.fillRect(0,0,3,size);g.fillStyle='#999783';g.fillRect(3,0,1,size);g.fillRect(0,3,size,1);g.fillStyle='#b5b39c';g.fillRect(size-2,0,2,size);g.fillRect(0,size-2,size,2);
  for(let i=0;i<2500;i++){g.fillStyle='rgba(67,65,45,.13)';g.fillRect(r()*size,r()*size,1,1);}
 }
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=anisotropy;return t;
}
export function createBackroomsView(T,scene,maze,renderer,{lighting=true,floorHoles=[],ceilingHoles=[],atmosphere=null}={}){
 if(lighting){scene.background=new T.Color('#a4a16a');scene.fog=new T.FogExp2('#a4a16a',.019);
 scene.add(new T.HemisphereLight('#fff5cb','#89815a',1.52));
 const light=new T.DirectionalLight('#fff1ce',.26);light.position.set(-2,9,3);scene.add(light);}
 const anisotropy=Math.max(1,Math.min(8,renderer?.capabilities.getMaxAnisotropy()??4));
 const mat=(map,color=0xffffff)=>new T.MeshStandardMaterial({map,color,vertexColors:true,roughness:1,side:T.DoubleSide});
 const wallMat=mat(texture(T,'wall',anisotropy)),floorMat=mat(texture(T,'floor',anisotropy)),roofMat=mat(texture(T,'ceiling',anisotropy));
 const geometryChunks=new Map(),colorCache=new Map(),H=maze.height,cell=maze.cell,fixtures=atmosphere??maze.fixtures;
 const chunk=(kind,x,z)=>{const k=kind+':'+Math.floor((x-maze.bounds.minX)/(cell*5))+':'+Math.floor((z-maze.bounds.minZ)/(cell*5));if(!geometryChunks.has(k))geometryChunks.set(k,{kind,p:[],n:[],uv:[],col:[],idx:[]});return geometryChunks.get(k);};
 // Diffuse overhead pools with darker floor/wall edges. No expensive dynamic
 // lights per ceiling panel; lighting is deterministic and baked per vertex.
 function brightness(x,y,z,kind){
  const k=kind+':'+Math.round(x*100)+':'+Math.round(y*100)+':'+Math.round(z*100);if(colorCache.has(k))return colorCache.get(k);
  const id=maze.cellOf({x,z}),i=id%maze.side,j=Math.floor(id/maze.side);let peak=0;
  for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const a=i+di,b=j+dj;if(a<0||a>=maze.side||b<0||b>=maze.side)continue;
   const f=fixtures[b*maze.side+a],dist=Math.hypot(x-f.x,z-f.z);peak=Math.max(peak,(atmosphere?f.strength:f.dim?.36:1)*Math.exp(-dist*dist/(atmosphere?16:12)));}
  let v=atmosphere?(kind==='floor'?.45+.43*peak:kind==='ceiling'?.56+.40*peak:.40+.45*peak+.065*Math.sin(y/H*Math.PI)):(kind==='floor'?.66+.27*peak:kind==='ceiling'?.80+.15*peak:.60+.32*peak+.075*Math.sin(y/H*Math.PI));
  if(kind==='wall')v*=atmosphere?.80+.20*Math.min(1,y/.45):.94+.06*Math.min(1,y/.32);
  colorCache.set(k,v);return v;
 }
 function quad(g,a,b,c,d,n,kind){
  const base=g.p.length/3;for(const q of [a,b,c,d]){g.p.push(...q);g.n.push(...n);
   const [x,y,z]=q;
   const uv=kind==='wall'?(Math.abs(n[0])>.5?[z/2.3,y/2.3]:Math.abs(n[2])>.5?[x/2.3,y/2.3]:[x/2.3,z/2.3]):kind==='floor'?[x/2.2,z/2.2]:[x/1.2,z/1.2];g.uv.push(...uv);
   const v=brightness(x,y,z,kind);g.col.push(v,v,v*.985);
  }g.idx.push(base,base+1,base+2,base,base+2,base+3);
 }
 for(let i=0;i<maze.count;i++){
  const c=maze.center(i),x0=c.x-cell/2,z0=c.z-cell/2;
  for(const kind of ['floor','ceiling']){
   const g=chunk(kind,c.x,c.z),y=kind==='floor'?0:H,n=kind==='floor'?[0,1,0]:[0,-1,0],step=cell/4;
   for(let j=0;j<4;j++)for(let k=0;k<4;k++){const x=x0+k*step,z=z0+j*step;
    const holes=kind==='floor'?floorHoles:ceilingHoles;
    const xs=[x,x+step],zs=[z,z+step];
    for(const h of holes){if(h.maxX<=x||h.minX>=x+step||h.maxZ<=z||h.minZ>=z+step)continue;
     if(h.minX>x&&h.minX<x+step)xs.push(h.minX);if(h.maxX>x&&h.maxX<x+step)xs.push(h.maxX);
     if(h.minZ>z&&h.minZ<z+step)zs.push(h.minZ);if(h.maxZ>z&&h.maxZ<z+step)zs.push(h.maxZ);
    }xs.sort((a,b)=>a-b);zs.sort((a,b)=>a-b);
    for(let a=0;a<xs.length-1;a++)for(let b=0;b<zs.length-1;b++){
     const x1=xs[a],x2=xs[a+1],z1=zs[b],z2=zs[b+1],mx=(x1+x2)/2,mz=(z1+z2)/2;
     if(holes.some(h=>mx>h.minX&&mx<h.maxX&&mz>h.minZ&&mz<h.maxZ))continue;
     if(kind==='floor')quad(g,[x1,y,z1],[x1,y,z2],[x2,y,z2],[x2,y,z1],n,kind);
     else quad(g,[x1,y,z1],[x2,y,z1],[x2,y,z2],[x1,y,z2],n,kind);
    }}
  }
 }
 function block(w,y0,y1){
  const x0=w.x-w.w/2,x1=w.x+w.w/2,z0=w.z-w.d/2,z1=w.z+w.d/2,g=chunk('wall',w.x,w.z);
  const sides=[
   {start:[x0,z0],end:[x0,z1],normal:[-1,0,0]},
   {start:[x1,z1],end:[x1,z0],normal:[1,0,0]},
   {start:[x1,z0],end:[x0,z0],normal:[0,0,-1]},
   {start:[x0,z1],end:[x1,z1],normal:[0,0,1]}
  ];
  for(const f of sides){const [x,z]=f.start,[xx,zz]=f.end,n=Math.max(1,Math.ceil(Math.hypot(xx-x,zz-z)/1.05)),m=Math.max(1,Math.ceil((y1-y0)/.53));
   for(let j=0;j<m;j++)for(let i=0;i<n;i++){const t=i/n,s=(i+1)/n,a=x+(xx-x)*t,b=z+(zz-z)*t,c=x+(xx-x)*s,d=z+(zz-z)*s,y=y0+(y1-y0)*j/m,yy=y0+(y1-y0)*(j+1)/m;quad(g,[a,y,b],[c,y,d],[c,yy,d],[a,yy,b],f.normal,'wall');}
  }
  if(y0>0)quad(g,[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0],'wall');
 }
 for(const w of maze.walls)block(w,0,H);
 for(const l of maze.lintels)block(l,l.y-l.h/2,l.y+l.h/2);
 for(const g of geometryChunks.values()){
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(g.p,3));geo.setAttribute('normal',new T.Float32BufferAttribute(g.n,3));geo.setAttribute('uv',new T.Float32BufferAttribute(g.uv,2));geo.setAttribute('color',new T.Float32BufferAttribute(g.col,3));geo.setIndex(g.idx);geo.computeBoundingSphere();scene.add(new T.Mesh(geo,g.kind==='floor'?floorMat:g.kind==='ceiling'?roofMat:wallMat));
 }
 colorCache.clear();
 const metal=new T.MeshStandardMaterial({color:'#918e73',roughness:.85}),dark=new T.MeshStandardMaterial({color:'#575442',roughness:.9});
 const bright=new T.MeshBasicMaterial({color:'#fffbe4'}),dim=new T.MeshBasicMaterial({color:'#857e53'});
 const box=new T.BoxGeometry(1,1,1),obj=new T.Object3D(),tubes=[],visibleFixtures=[];
 function instances(items,material){if(!items.length)return;const mesh=new T.InstancedMesh(box,material,items.length);
  items.forEach((f,i)=>{obj.position.set(f.x,f.y,f.z);obj.scale.set(f.w,f.h,f.d);obj.rotation.set(0,0,0);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();scene.add(mesh);}
 for(let z=0;z<maze.side;z+=5)for(let x=0;x<maze.side;x+=5){
  const fi=fixtures.filter((f,i)=>i%maze.side>=x&&i%maze.side<x+5&&Math.floor(i/maze.side)>=z&&Math.floor(i/maze.side)<z+5&&!ceilingHoles.some(h=>f.x>h.minX-.8&&f.x<h.maxX+.8&&f.z>h.minZ-.8&&f.z<h.maxZ+.8));
  const frame=fi.map(f=>({...f,y:H-.038,w:f.axis==='z'?.54:1.35,d:f.axis==='z'?1.35:.54,h:.076}));
  instances(frame,metal);
  const panel=f=>({...f,y:H-.085,w:f.w-.08,d:f.d-.08,h:.02});
  if(atmosphere){
   visibleFixtures.push(...fi);
   instances(frame.filter(f=>f.state==='steady').map(panel),bright);
   instances(frame.filter(f=>f.state==='dim').map(panel),dim);
   for(const f of frame.filter(f=>f.state==='unstable')){
    const p=panel(f),material=new T.MeshBasicMaterial({color:'#fff4d2'}),mesh=new T.Mesh(box,material);
    mesh.position.set(p.x,p.y,p.z);mesh.scale.set(p.w,p.h,p.d);scene.add(mesh);tubes.push({f,material});
   }
  }else{
   instances(frame.filter(f=>!f.dim).map(panel),bright);instances(frame.filter(f=>f.dim).map(panel),dim);
  }
 }
 // Scattered boarded service panels high on the wall, vents (decorative).
 // Keep the navigable floor mostly empty and the atmosphere liminal.
 const vents=[];
 for(let i=0;i<maze.walls.length;i+=67){const w=maze.walls[i];if(Math.max(w.w,w.d)<2.9)continue;const xx=w.w>w.d;vents.push({x:w.x+(xx?0:w.w/2+.015),z:w.z+(xx?w.d/2+.015:0),y:2.63,w:xx?1.1:.028,d:xx?.028:1.1,h:.22});}
 instances(vents,dark);
 const warm=new T.Color('#fff4d2'),darkTube=new T.Color('#857e53');
 function updateTubes(t,enabled=true){for(const {f,material} of tubes)material.color.copy(darkTube).lerp(warm,Math.max(.08,Math.min(1,tubeLevel(f,t,enabled))));}
 return {chunks:geometryChunks.size,fixtureCount:maze.count,visibleFixtures,updateTubes};
}
