// Procedural original liminal maze and creature models. No existing
// character, game assets, gore or injury geometries.
function texture(T,kind){
 if(typeof document==='undefined')return null;
 const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');
 if(!ctx)return null;let seed=391;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 if(kind==='wall'){
  ctx.fillStyle='#bca46a';ctx.fillRect(0,0,128,128);
  for(let x=0;x<128;x+=16){ctx.fillStyle=x%32===0?'#c4ac72':'#b39a62';ctx.fillRect(x,0,5,128);ctx.fillStyle='#d1b982';ctx.fillRect(x+6,0,1,128);}
  for(let i=0;i<1900;i++){ctx.fillStyle=rand()>.5?'rgba(78,61,28,.09)':'rgba(242,225,166,.10)';ctx.fillRect(rand()*128,rand()*128,1.2,2);}
 }else{
  ctx.fillStyle='#72613e';ctx.fillRect(0,0,128,128);
  for(let i=0;i<5500;i++){ctx.fillStyle=rand()>.5?'rgba(43,32,14,.20)':'rgba(211,183,117,.16)';ctx.fillRect(rand()*128,rand()*128,1+rand()*2,1);}
 }
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=2;return t;
}
function instances(T,scene,geometry,material,items){
 const mesh=new T.InstancedMesh(geometry,material,items.length),o=new T.Object3D();
 items.forEach((r,i)=>{o.position.set(r.x,r.y,r.z);o.scale.set(r.w??1,r.h??1,r.d??1);o.rotation.set(0,r.yaw??0,0);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);});
 mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();scene.add(mesh);return mesh;
}
export function createMazeView(T,scene,maze,round){
 scene.background=new T.Color('#80744b');scene.fog=new T.FogExp2('#87774c',.063);
 scene.add(new T.HemisphereLight('#ead4a1','#3c352b',1.6));
 const fill=new T.DirectionalLight('#ffe5b5',.67);fill.position.set(5,9,-4);scene.add(fill);
 const box=new T.BoxGeometry(1,1,1),sphere=new T.SphereGeometry(1,14,10),cylinder=new T.CylinderGeometry(1,1,1,12);
 const mat=(color,roughness=.86)=>new T.MeshStandardMaterial({color,roughness});
 const wallpaper=texture(T,'wall'),carpet=texture(T,'floor');if(carpet)carpet.repeat.set(27,27);
 const wallMat=new T.MeshStandardMaterial({color:'#d1b978',map:wallpaper,roughness:.93}),floorMat=new T.MeshStandardMaterial({color:'#ba9b64',map:carpet,roughness:1}),trim=mat('#6c5a36'),ceil=mat('#c3b58e'),fixtureMat=mat('#665d48'),lightMat=new T.MeshBasicMaterial({color:'#fff2c9'}),markMat=new T.MeshBasicMaterial({color:'#d9cc80'});
 const floor=new T.Mesh(new T.PlaneGeometry(maze.bounds.maxX-maze.bounds.minX,maze.bounds.maxZ-maze.bounds.minZ),floorMat);floor.rotation.x=-Math.PI/2;scene.add(floor);
 const ceiling=new T.Mesh(box,ceil);ceiling.position.y=3.11;ceiling.scale.set(maze.bounds.maxX-maze.bounds.minX+.3,.13,maze.bounds.maxZ-maze.bounds.minZ+.3);scene.add(ceiling);
 instances(T,scene,box,wallMat,maze.walls.map(w=>({...w,y:1.54,h:3.08})));
 instances(T,scene,box,trim,maze.walls.map(w=>({x:w.x,z:w.z,y:.105,w:w.w+.026,d:w.d+.026,h:.21})));
 const fixtures=Array.from({length:maze.count},(_,i)=>({...maze.center(i),y:3.01,w:1.14,h:.075,d:.43}));
 instances(T,scene,box,fixtureMat,fixtures);instances(T,scene,box,lightMat,fixtures.map(f=>({...f,y:2.963,w:f.w*.92,h:.035,d:f.d*.80})));
 const safe=maze.doors.filter(d=>d.type==='narrow');
 // Warm-colored vertical jambs identify the tight passages from either side.
 const jambs=[];for(const d of safe)for(const sign of [-1,1]){
  jambs.push({x:d.x+(d.axis==='z'?sign*(d.gap/2+.03):0),z:d.z+(d.axis==='x'?sign*(d.gap/2+.03):0),y:1.51,w:d.axis==='x'?.224:.055,d:d.axis==='x'?.055:.224,h:3});
 }
 instances(T,scene,box,markMat,jambs);
 const green=mat('#698d3c'),darkGreen=mat('#4e692b'),face=mat('#afb68a'),eyeMat=new T.MeshBasicMaterial({color:'#f2d18a'}),pupil=mat('#2e3026'),
 shade=mat('#382b3c',.98),shade2=mat('#554251'),mask=mat('#776a79'),glow=new T.MeshBasicMaterial({color:'#f3dcaa'});
 function ell(g,material,x,y,z,sx,sy,sz){const o=new T.Mesh(sphere,material);o.position.set(x,y,z);o.scale.set(sx,sy,sz);g.add(o);return o;}
 function limb(g,material,side,shoulderY,x,length,lowerLength,wide){
  const upper=new T.Group();upper.position.set(side*x,shoulderY,0);g.add(upper);
  ell(upper,material,0,-length*.49,0,wide,length*.57,wide);
  const lower=new T.Group();lower.position.y=-length;upper.add(lower);
  ell(lower,material,0,-lowerLength*.46,0,wide*.77,lowerLength*.57,wide*.8);
  ell(lower,material,0,-lowerLength*.95,.018,wide*1.12,wide*1.05,wide*.70);
  return {upper,lower,side};
 }
 function model(hunter=false){
  const g=new T.Group(),body=new T.Group(),arms=[];g.add(body);
  if(hunter){
   // Original long-limbed shadow: a tall tapering shape, smooth mask and
   // uneven pale eye lights, not a recreation of the reference character.
   ell(body,shade,0,1.30,0,.40,.70,.26);
   ell(body,shade2,0,1.74,-.018,.32,.41,.26);
   ell(body,shade,0,2.22,0,.30,.39,.27);
   ell(body,mask,0,2.22,.184,.205,.26,.105);
   ell(body,glow,-.09,2.28,.264,.058,.088,.025);
   ell(body,glow,.095,2.31,.260,.045,.063,.025);
   for(const side of [-1,1]){
    arms.push(limb(body,shade,side,1.84,.36,.82,.79,.108));
    const leg=ell(body,shade,side*.16,.47,0,.135,.49,.16);leg.rotation.z=-side*.11;
   }
   ell(body,shade2,0,.80,0,.25,.28,.21);
  }else{
   ell(body,green,0,.78,0,.31,.42,.24);ell(body,face,0,.74,.196,.19,.27,.07);
   ell(body,green,0,1.35,0,.265,.26,.23);
   for(const side of [-1,1]){
    ell(body,darkGreen,side*.25,1.37,0,.09,.115,.075);ell(body,face,side*.105,1.37,.17,.123,.13,.06);
    ell(body,eyeMat,side*.095,1.414,.225,.047,.056,.022);ell(body,pupil,side*.095,1.414,.244,.023,.031,.011);
    arms.push(limb(body,green,side,1.07,.29,.53,.51,.105));
   }ell(body,face,0,1.26,.207,.15,.08,.06);
  }
  scene.add(g);return {g,body,arms,hunter};
 }
 const bots=round.bots.map(()=>model()),hunter=model(true);
 function paint(m,a,t){
  m.g.position.set(a.pos.x,0,a.pos.z);m.g.rotation.y=a.yaw;
  const moving=Math.min(1,a.speed/3),phase=a.wave,stunned=a.mode==='stunned';
  m.body.position.y=stunned?-.12:moving*Math.abs(Math.sin(phase))*(m.hunter?.13:.095);
  m.body.rotation.z=stunned?.18:Math.sin(phase*.5)*moving*.045;
  for(const [i,r] of m.arms.entries()){
   r.upper.rotation.z=r.side*(m.hunter?.16:.28);
   r.upper.rotation.x=(i===0?1:-1)*Math.sin(phase)*moving*(m.hunter?.8:.68)+.12;
   r.lower.rotation.x=-.30-Math.max(0,Math.sin(phase+(i*Math.PI)))*moving*.34;
  }
 }
 function update(s){
  for(let i=0;i<bots.length;i++)paint(bots[i],s.bots[i],s.elapsed);paint(hunter,s.hunter,s.elapsed);
 }
 update(round);return{update};
}
