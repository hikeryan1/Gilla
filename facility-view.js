import {CELL,HEIGHT,ZONES} from './facility-core.js?v=3';
function random(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
const colors={A:0x718078,S:0x647474,L:0xb0b8ae,C:0x777c78,T:0xa2aea1,M:0x777e71,W:0x777b69,P:0x6a726c,H:0x818680,E:0x677a80,V:0x606e70,R:0x777d76};
const accent={A:0x657d7a,S:0x527c93,L:0x61908b,C:0xb28a47,T:0x6b8e8d,M:0x93815c,W:0x9b8657,P:0xb39850,H:0x718584,E:0x4b676c,V:0x687d7d,R:0x79695a};
const lampTone={A:0xc8e6df,S:0x97c9e0,L:0xcfeddf,C:0xdfb985,T:0xb7d5d7,M:0xc5c5a5,W:0xe5c48f,P:0xedbd7c,H:0xc4d4c5,E:0xbcd5d7,V:0x8caaae,R:0xd5c6aa};
export function createFacilityView(T,scene,layout,{canvasFactory=()=>globalThis.document?.createElement('canvas'),anisotropy=8}={}){
 const rng=random(71091);
 const materials={},batches=new Map(),fixtures=[],signs=[],doorPanels=[];
 const g=new T.Group();g.name='Sector Zero — facility architecture';scene.add(g);
 scene.background=new T.Color(0x111718);scene.fog=new T.FogExp2(0x111718,.035);
 const hemi=new T.HemisphereLight(0xc7d6da,0x7b8075,.41),ambient=new T.AmbientLight(0xc4c9c2,.13);scene.add(hemi,ambient);
 const fillCanvas=(size,paint,height=size)=>{const c=canvasFactory();if(!c)return null;c.width=size;c.height=height;const ctx=c.getContext('2d');if(!ctx)return null;paint(ctx,size,height);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=anisotropy;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;return tex;};
 function surface(kind){
  const tex=fillCanvas(1024,(c,s)=>{
   const r=random(kind==='floor'?194:kind==='metal'?96:765),im=c.createImageData(s,s);
   for(let y=0;y<s;y++)for(let x=0;x<s;x++){
    const i=(x+y*s)*4,X=x/2,Y=y/2,m=7*Math.sin(X*.043)+6*Math.sin(Y*.031+X*.014)+5*Math.sin(X*.015-Y*.064);
    const grime=kind==='wall'?Math.max(0,Math.sin(X*.013+Y*.011)*Math.sin(Y*.019-X*.031))*18:0;const v=Math.max(95,Math.min(245,kind==='metal'?199+m*.25+r()*8:179+m+r()*14-grime));
    im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255;
   }c.putImageData(im,0,0);
   if(kind==='floor'){
    c.strokeStyle='rgba(24,31,32,.35)';c.lineWidth=4;
    for(let i=0;i<6;i++){const p=i*s/6;c.beginPath();c.moveTo(p,0);c.lineTo(p,s);c.moveTo(0,p);c.lineTo(s,p);c.stroke();}
    for(let i=0;i<480;i++){c.fillStyle='rgba(30,35,33,'+(.03+r()*.10)+')';c.fillRect(r()*s,r()*s,r()*9+1,1+r()*2);}
   }else if(kind==='metal'){
    for(let i=0;i<260;i++){c.fillStyle='rgba(255,255,255,.11)';c.fillRect(r()*s,r()*s,r()*80+5,1);}
   }else {
    for(let i=0;i<55;i++){const x=r()*s,y=r()*s;c.fillStyle='rgba(41,44,40,.06)';c.fillRect(x,y,r()*4+1,r()*130+15);}
    for(let i=0;i<185;i++){c.fillStyle='rgba(30,37,33,.10)';c.fillRect(r()*s,r()*s,1+r()*2,1+r()*3);}
   }
  });if(tex){tex.wrapS=tex.wrapT=T.RepeatWrapping;}return tex;
 }
 const concrete=surface('wall'),floor=surface('floor'),metal=surface('metal');
 const mat=(name,color,opts={})=>materials[name]??(materials[name]=new T.MeshStandardMaterial({color,roughness:.86,...opts}));
 for(const z of Object.keys(ZONES)){
  mat('wall'+z,colors[z],{map:concrete,roughness:.93});
  mat('floor'+z,z==='M'||z==='P'?0x676d66:z==='C'?0x777873:0x8b928e,{map:floor,roughness:.69});
  mat('accent'+z,accent[z],{map:metal,roughness:.57,metalness:.2});
  mat('lamp'+z,lampTone[z],{emissive:lampTone[z],emissiveIntensity:1.8});
 }
 const m={
  ceiling:mat('ceiling',0x969e99,{map:concrete}), beam:mat('beam',0x384542,{map:metal}), trim:mat('trim',0x313c3c,{map:metal}),
  black:mat('black',0x172225), steel:mat('steel',0x7f9292,{map:metal,metalness:.46,roughness:.43}),
  lightSteel:mat('lightSteel',0xa4afab,{map:metal,metalness:.23,roughness:.53}), darkSteel:mat('darkSteel',0x37474a,{map:metal,metalness:.38,roughness:.47}),
  white:mat('white',0xc0c9bd,{map:concrete}), rubber:mat('rubber',0x292f2c), yellow:mat('yellow',0xc4a04b,{map:metal}),
  orange:mat('orange',0xa56c3a,{map:metal}), blue:mat('blue',0x345b68,{map:metal}), green:mat('green',0x566f56,{map:metal}),
  paper:mat('paper',0xc2bdab), card:mat('card',0x8c7a57,{map:concrete}), cushion:mat('cushion',0x3d6468),
  cyan:mat('cyan',0x61acb3,{emissive:0x46989e,emissiveIntensity:.7}), red:mat('red',0xa53b2d,{emissive:0xaa3020,emissiveIntensity:1.15}),
  amber:mat('amber',0xd8a14c,{emissive:0xb87818,emissiveIntensity:.85}), blackGlass:mat('blackGlass',0x172f33,{metalness:.45,roughness:.2}),
  glass:mat('glass',0x6b9b9c,{transparent:true,opacity:.24,depthWrite:false,roughness:.18,metalness:.12}),
  shadow:mat('shadow',0x252f2c,{transparent:true,opacity:.35,depthWrite:false}),
 };
 const q=new T.Quaternion(),v=new T.Vector3(),s=new T.Vector3(1,1,1),e=new T.Euler(),matrix=new T.Matrix4();
 const round=n=>+n.toFixed(3);
 const geomCache=new Map();
 function geometry(kind,w,h,d){
  const k=[kind,w,h,d].map(a=>typeof a==='number'?round(a):a).join('|');
  if(!geomCache.has(k)){
   const geo=kind==='box'?new T.BoxGeometry(w,h,d):new T.CylinderGeometry(w/2,w/2,h,kind==='pipe'?12:20);
   if(kind==='box'){
    const uv=geo.attributes.uv,scales=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
    for(let i=0;i<uv.count;i++){const [a,b]=scales[Math.floor(i/4)];uv.setXY(i,uv.getX(i)*a/2,uv.getY(i)*b/2);}
    uv.needsUpdate=true;
   }
   geomCache.set(k,geo);
  }return [k,geomCache.get(k)];
 }
 function shape(kind,w,h,d,x,y,z,material,ry=0,rx=0,rz=0){
  const [k,geo]=geometry(kind,w,h,d);e.set(rx,ry,rz,'YXZ');q.setFromEuler(e);v.set(x,y,z);matrix.compose(v,q,s);
  if(material.transparent&&material===m.glass){const mesh=new T.Mesh(geo,material);mesh.position.copy(v);mesh.quaternion.copy(q);g.add(mesh);return;}
  const key=k+'|'+material.id;
  if(!batches.has(key))batches.set(key,{geo,mat:material,matrices:[]});
  batches.get(key).matrices.push(matrix.clone());
 }
 const box=(w,h,d,x,y,z,mat,ry=0,rx=0,rz=0)=>shape('box',w,h,d,x,y,z,mat,ry,rx,rz);
 const cyl=(diam,h,x,y,z,mat,ry=0,rx=0,rz=0)=>shape('cyl',diam,h,diam,x,y,z,mat,ry,rx,rz);
 const pipe=(diam,h,x,y,z,mat,ry=0,rx=0,rz=0)=>shape('pipe',diam,h,diam,x,y,z,mat,ry,rx,rz);
 const signCache=new Map();
 function label(text,sub,x,y,z,w,h,yaw=0,variant='white'){
  const id=[text,sub,variant,Math.round(w/h*10)].join('|');
  if(!signCache.has(id)){
   const resolution=w<.70?512:w<1.3?768:1024;
   const tex=fillCanvas(resolution,(c,s,H)=>{
    const screen=variant==='screen',warning=variant==='warn';
    c.fillStyle=screen?'#10262c':warning?'#b49a59':'#c0c9c0';c.fillRect(0,0,s,H);
    c.fillStyle=screen?'#23434b':warning?'#292d2c':'#354747';c.fillRect(0,0,s,H*.1);c.fillRect(0,H*.90,s,H*.1);
    c.strokeStyle=screen?'#44838a':'#263235';c.lineWidth=5;c.strokeRect(7,7,s-14,H-14);
    c.fillStyle=screen?'#7bdecf':'#1e2d2d';c.textAlign='center';c.textBaseline='middle';
    c.font='bold '+Math.round(H*.34)+'px monospace';c.fillText(text,s/2,H*.36,s*.91);
    c.font=Math.round(H*.23)+'px monospace';c.fillText(sub,s/2,H*.69,s*.91);
    if(screen){c.strokeStyle='#58a6a1';c.lineWidth=2;c.beginPath();for(let i=0;i<25;i++){const xx=35+i*18,yy=H*.85+Math.sin(i*1.2)*H*.04+Math.cos(i*.7)*H*.025;i?c.lineTo(xx,yy):c.moveTo(xx,yy);}c.stroke();}
   },Math.max(128,Math.min(resolution,Math.round(resolution*h/w))));
   signCache.set(id,tex?new T.MeshBasicMaterial({map:tex,toneMapped:false}):new T.MeshBasicMaterial({color:variant==='screen'?0x448b88:0xaebbad}));
  }
  const panel=new T.Mesh(new T.PlaneGeometry(w,h),signCache.get(id));panel.position.set(x,y,z);panel.rotation.y=yaw;g.add(panel);signs.push(panel);
 }
 // Tiles use real geometric joints, ceiling grid, alternating service strips.
 for(const c of layout.cells){
  const {x,z,zone,col,row}=c,fl=materials['floor'+zone];
  box(CELL,.14,CELL,x,-.075,z,fl);
  if(zone==='V'){
   // Accessible crawl duct: actual 1.26 m clear width and 1.4 m ceiling.
   for(const side of [-1,1]){
    box(CELL,HEIGHT,1.36,x,HEIGHT/2,z+side*1.32,m.darkSteel);
    box(CELL,1.4,.022,x,.71,z+side*.645,m.steel);
    for(let k=0;k<4;k++)box(.035,1.36,.04,x-1.5+k,.70,z+side*.629,m.trim);
   }
   box(CELL,.18,1.28,x,1.49,z,m.darkSteel);
   box(CELL,.025,.105,x,1.382,z,m.black);
   if(col%2===0){box(.48,.035,.10,x,1.368,z,m.amber);fixtures.push({x,y:1.24,z,zone,power:2.5,tint:0xe4b77e,phase:0,emergency:true});}
   for(let i=0;i<7;i++)box(.04,.012,1.22,x-1.5+i*.5,.015,z,m.trim);
   continue;
  }
  if(zone==='E'){
   // Enclosed lift cab: steel panels, rails, ceiling light and control panel.
   for(const side of [-1,1]){
    box(CELL,.88,.07,x,.52,z+side*1.87,m.darkSteel);
    box(CELL,.07,.11,x,1.14,z+side*1.82,m.lightSteel);
    for(let k=0;k<4;k++)box(.022,2.16,.045,x-1.46+k*.98,2.12,z+side*1.87,m.trim);
   }
   box(.10,.84,3.7,x+1.83,.48,z,m.darkSteel);box(.15,.07,3.7,x+1.79,1.14,z,m.lightSteel);
   box(3.85,.13,3.85,x,2.93,z,m.darkSteel);box(2.6,.035,.5,x,2.85,z,materials.lampE);
   box(.10,.78,.62,x+1.72,1.45,z,m.darkSteel);
   label('LIFT '+(layout.spec?.code??'B01'),'ACCESS ALL LEVELS',x+1.66,1.58,z,.51,.36,-Math.PI/2,'screen');
   for(let k=0;k<3;k++)box(.11,.10,.11,x+1.65,1.26,z-.18+k*.18,k===layout.level-1?m.cyan:m.steel);
   fixtures.push({x,y:2.68,z,zone,power:20,tint:lampTone.E,phase:0,emergency:true});
   continue;
  }
  box(CELL,.14,CELL,x,HEIGHT+.07,z,m.ceiling);
  for(let i=-1;i<=1;i+=2){
   box(.026,.006,CELL,x+i*1.98,.002,z,m.trim);
   box(CELL,.006,.026,x,.003,z+i*1.98,m.trim);
   box(.055,.06,CELL,x+i*1.98,HEIGHT-.03,z,m.beam);
   box(CELL,.06,.055,x,HEIGHT-.03,z+i*1.98,m.beam);
  }
  // Ceiling cross braces and service conduits. Different silhouettes for corridors and rooms.
  box(CELL,.15,.14,x,HEIGHT-.08,z+1.94,m.beam);
  if(zone==='H'||zone==='M'||zone==='P'||zone==='C'){
   for(let i=0;i<2;i++){
    const px=x-1.5+i*.24,d=i===0?.13:.075,py=HEIGHT-.38-i*.10;
    pipe(d,CELL,px,py,z,i?m.steel:m.darkSteel,0,Math.PI/2);
    for(const dz of [-1.5,1.5]){box(.38,.08,.13,px,py+.08,z+dz,m.trim);box(.04,.32,.04,px,py+.17,z+dz,m.steel);}
   }
   box(.62,.17,CELL,x+1.45,HEIGHT-.23,z,m.darkSteel);
   for(const dz of [-1.35,1.35])box(.67,.21,.065,x+1.45,HEIGHT-.23,z+dz,m.steel);
  }
  if(zone==='H'){
   for(const side of [-1,1])box(.045,.008,3.8,x+side*1.62,.005,z,m.yellow);
  }
  if(zone==='C'||zone==='P'){
   for(let i=0;i<6;i++)box(.24,.009,.08,x-1.5+i*.6,.005,z+1.7,i%2?m.black:m.yellow);
  }
  // Broken/off fixtures mixed with working fixtures, never rapidly strobing.
  const lit=(col*7+row*11)%13!==5;
  const length=zone==='H'?2.1:2.45;
  box(length+.18,.13,.42,x,HEIGHT-.12,z,m.darkSteel);
  box(length,.035,.24,x,HEIGHT-.21,z,lit?materials['lamp'+zone]:m.black);
  box(length,.035,.04,x,HEIGHT-.215,z+.165,m.steel);
  box(length,.035,.04,x,HEIGHT-.215,z-.165,m.steel);
  if(lit)fixtures.push({x,y:HEIGHT-.48,z,zone,power:zone==='C'||zone==='M'?13:23,tint:lampTone[zone],phase:rng()*6});
  if((col+row)%3===0){
   box(.38,.12,.24,x+1.2,HEIGHT-.25,z+.85,m.darkSteel);
   box(.30,.045,.15,x+1.2,HEIGHT-.33,z+.85,m.amber);
   fixtures.push({x:x+1.2,y:HEIGHT-.47,z:z+.85,zone,power:4,tint:0xe3aa5d,phase:0,emergency:true});
  }
  if((row+col)%3===0){
   box(.65,.055,.65,x+1.15,HEIGHT-.07,z-.9,m.black);
   for(let i=0;i<7;i++)box(.48,.025,.025,x+1.15,HEIGHT-.11,z-1.13+i*.075,m.steel);
  }
  // Scattered scuffed flooring and fallen paper; no graphic content.
  if((row*3+col)%4===0){
   box(.26,.005,.34,x+.87,.009,z-.72,m.paper,rng()*2);
   box(.21,.006,.29,x+.99,.012,z-.6,m.paper,rng()*2);
  }
 }
 for(const w of layout.walls){
  const {x,z,axis,length,zoneA,zoneB}=w;
  const along=axis==='x',width=along?length:.24,depth=along?.24:length;
  // Separate inner wall skin on each face gives adjacent rooms their own palette.
  box(width,HEIGHT,depth,x,HEIGHT/2,z,materials['wall'+zoneA]);
  for(const side of [-1,1]){
   // Axis orientation is independent of zone ordering; opposite skin still gives subtle visual variation.
   const zone=side===1&&zoneB!=='.'?zoneB:zoneA;
   const px=x+(!along?side*.127:0),pz=z+(along?side*.127:0);
   const ww=along?length:.025,dd=along?.025:length;
   box(ww,1.03,dd,px,.56,pz,materials['accent'+zone]);
   box(ww,.09,dd,px,1.11,pz,m.lightSteel);
   box(ww,.14,dd,px,.08,pz,m.trim);
   box(ww,.06,dd,px,3.52,pz,m.beam);
   // Ribbed seams, fasteners, conduit on long wall panels.
   if(length>2){
    for(const sign of [-1,1]){
     const xx=px+(along?sign*1.92:0),zz=pz+(!along?sign*1.92:0);
     box(along?.055:.075,2.4,along?.075:.055,xx,2.22,zz,m.steel);
    }
    if((Math.round(x+z)%3)===0){
     // High wall air return, louver blades and dark mounting plate.
     const vx=px+(!along?side*.047:0),vz=pz+(along?side*.047:0);
     box(along?1.04:.12,.49,along?.12:1.04,vx,2.89,vz,m.darkSteel);
     for(let j=0;j<7;j++)box(along?.92:.14,.025,along?.14:.92,vx,2.69+j*.066,vz,m.steel);
    }
    if(zone==='H'||zone==='M'||zone==='P'){
     const vx=px+(!along?side*.12:0),vz=pz+(along?side*.12:0);
     pipe(.092,length,vx,3.25,vz,m.steel,0,along?0:Math.PI/2,along?Math.PI/2:0);
     for(const t of [-1.15,1.15])box(along?.06:.14,.17,along?.14:.06,vx+(along?t:0),3.25,vz+(along?0:t),m.darkSteel);
    }
    if((Math.round(x+z)&3)===0){
     box(along?.52:.13,.7,along?.13:.52,px+(!along?side*.055:0),1.61,pz+(along?side*.055:0),m.darkSteel);
     box(along?.4:.14,.49,along?.14:.4,px+(!along?side*.08:0),1.63,pz+(along?side*.08:0),m.lightSteel);
     box(along?.08:.15,.08,along?.15:.08,px+(!along?side*.14:0),1.88,pz+(along?side*.14:0),m.amber);
    }
   }
  }
 }
 for(const d of layout.doors){
  const {x,z,axis,width,zoneA,zoneB}=d,a=axis==='x';
  const doorMat=zoneA==='C'||zoneB==='C'?m.yellow:m.steel;
  if(d.vent){
   const yy=1.4;
   box(a?width+.10:.30,HEIGHT-yy,a?.30:width+.10,x,(HEIGHT+yy)/2,z,m.darkSteel);
   box(a?width+.20:.42,.12,a?.42:width+.20,x,yy,z,m.steel);
   for(const side of [-1,1]){
    const offset=side*(width/2+.04);
    box(a?.09:.38,yy,a?.38:.09,x+(a?offset:0),yy/2,z+(a?0:offset),m.steel);
    label('SERVICE DUCT','CROUCH TO ENTER',x+(!a?side*.23:0),1.77,z+(a?side*.23:0),1.1,.29,a?(side===1?0:Math.PI):(side===1?Math.PI/2:-Math.PI/2),'warn');
   }
   continue;
  }
  if(layout.level){
   const group=new T.Group();group.position.set(x,0,z);group.rotation.y=a?0:Math.PI/2;g.add(group);
   const halves=[];
   for(const side of [-1,1]){
    const half=new T.Group();group.add(half);
    const panel=(w,h,d,px,py,pz,mat)=>{const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);mesh.position.set(px,py,pz);half.add(mesh);};
    panel(width/2,2.55,.17,0,1.275,0,doorMat);
    panel(width/2-.13,2.18,.19,0,1.28,0,m.darkSteel);
    panel(.32,.55,.205,0,1.65,0,m.blackGlass);
    panel(width/2-.13,.10,.21,0,.30,0,m.yellow);
    panel(.055,1.96,.23,-side*(width/4-.06),1.27,0,m.steel);
    halves.push({half,side});
   }
   doorPanels.push({d,halves});
  }
  // Recessed sliding bulkhead door, fully open in the environment preview.
  box(a?width+.23:.35,HEIGHT-2.58,a?.35:width+.23,x,(HEIGHT+2.58)/2,z,m.darkSteel);
  for(const side of [-1,1]){
   const dx=a?side*(width/2+.055):0,dz=a?0:side*(width/2+.055);
   box(a?.13:.5,2.72,a?.5:.13,x+dx,1.36,z+dz,doorMat);
   box(a?.06:.55,2.48,a?.55:.06,x+dx,1.26,z+dz,m.black);
   box(a?.24:.015,.015,a?.015:.24,x+dx,.01,z+dz,m.yellow);
   box(a?.18:.11,.34,a?.11:.18,x+dx,2.86,z+dz,m.amber);
  }
  box(a?width+.27:.5,.16,a?.5:width+.27,x,2.62,z,doorMat);
  box(a?width:.44,.025,a?.44:width,x,.014,z,m.steel);
  for(let i=0;i<8;i++)box(a?.18:.31,.008,a?.31:.18,x+(a?(i-3.5)*.25:0),.03,z+(a?0:(i-3.5)*.25),i%2?m.black:m.yellow);
  // The text faces both approaches. Destination indicated by the adjacent zone.
  for(const side of [-1,1]){
   const facing=a?(side===1?0:Math.PI):(side===1?Math.PI/2:-Math.PI/2);
   const to=side===1?zoneA:zoneB;const dest=ZONES[to]??ZONES.H;
   label(dest.code,dest.name,x+(!a?side*.27:0),3.03,z+(a?side*.27:0),1.82,.49,facing,to==='C'?'warn':'white');
   const rx=x+(a?1.32:side*.22),rz=z+(a?side*.22:1.32);
   box(a?.18:.10,.31,a?.10:.18,rx,1.21,rz,m.darkSteel);box(a?.1:.12,.09,a?.12:.1,rx,1.26,rz,m.cyan);
  }
 }
 // Furniture is constructed from many smaller manufactured components, not just boxes.
 for(const p of layout.props){
  const {kind,x,z,rotation:r}=p,co=Math.cos(r),si=Math.sin(r),rotated=Math.abs(si)>.5,w=rotated?p.d:p.w,d=rotated?p.w:p.d;
  const X=(a,b)=>x+co*a+si*b,Z=(a,b)=>z-si*a+co*b;
  const B=(a,h,b,lx,y,lz,mat,ry=0)=>box(a,h,b,X(lx,lz),y,Z(lx,lz),mat,r+ry);
  const C=(diam,h,lx,y,lz,mat,rx=0,rz=0)=>cyl(diam,h,X(lx,lz),y,Z(lx,lz),mat,r,rx,rz);
  const L=(t,sub,lx,y,lz,a,h,variant='screen')=>label(t,sub,X(lx,lz),y,Z(lx,lz),a,h,r,variant);
  B(w+.12,.007,d+.12,0,.009,0,m.shadow);
  function desk(top=.88){
   B(w,.10,d,0,top,0,m.lightSteel);
   for(const i of [-1,1])for(const j of [-1,1])B(.10,top-.05,.10,i*(w/2-.11),(top-.05)/2,j*(d/2-.10),m.darkSteel);
   B(w-.15,.11,.12,0,.18,-d/2+.1,m.steel);
  }
  function monitor(lx,lz,name='OFFLINE'){
   B(.29,.055,.24,lx,.97,lz,m.black);B(.065,.24,.08,lx,1.10,lz,m.steel);
   B(.55,.39,.095,lx,1.33,lz,m.darkSteel);
   L(name,'SIGNAL LOST',lx,1.33,lz+.052,.49,.32);
   B(.38,.035,.16,lx,.95,lz+.29,m.black);
   for(let i=0;i<5;i++)B(.045,.008,.12,lx-.14+i*.065,.972,lz+.29,m.steel);
  }
  if(['reception','security','desk','lab','workbench'].includes(kind)){
   desk();
   if(kind==='reception'||kind==='security'){
    B(w-.12,.70,.13,0,.45,d/2-.08,m.darkSteel);
    const count=kind==='security'?5:2;
    for(let i=0;i<count;i++)monitor((i-(count-1)/2)*Math.min(1.12,w/count),-.18,kind==='security'?'CAM '+String(i+1).padStart(2,'0'):'ACCESS');
    L(kind==='security'?'SECURITY':'RECEPTION','AUTHORIZED PERSONNEL',0,.47,d/2-.007,1.54,.30,'white');
   }else if(kind==='lab'){
    B(w,.66,.11,0,.48,-d/2+.12,m.white);B(w-.17,.08,.12,0,1.27,-d/2+.08,m.steel);
    const count=Math.max(2,Math.floor(w/.85));
    for(let i=0;i<count;i++){
     const xx=(i-(count-1)/2)*.72;
     if(i%3===0){B(.48,.30,.37,xx,1.08,-.1,m.darkSteel);L('SAMPLE','STANDBY',xx,1.1,.09,.4,.19);B(.36,.035,.1,xx,.96,.2,m.lightSteel);}
     else if(i%3===1){C(.19,.30,xx,1.08,-.04,m.glass);C(.21,.045,xx,1.24,-.04,m.steel);C(.20,.045,xx,.93,-.04,m.black);C(.09,.14,xx,1.01,-.04,m.cyan);}
     else{B(.43,.07,.34,xx,.97,0,m.black);C(.1,.25,xx,1.11,-.08,m.steel);B(.25,.13,.15,xx,1.26,-.02,m.lightSteel);B(.10,.09,.11,xx,1.18,.11,m.black);}
    }
   }else if(kind==='workbench'){
    B(w-.15,.8,.07,0,1.31,-d/2+.08,m.darkSteel);
    for(let i=0;i<12;i++){B(.035,.31,.035,-w/2+.28+i*.44,1.45,-d/2+.16,m.steel);B(.14,.045,.06,-w/2+.28+i*.44,1.62,-d/2+.16,m.steel);}
    for(let i=0;i<4;i++){B(.4,.28,.36,-w/2+.55+i*1.15,1.08,0,m.orange);B(.2,.035,.25,-w/2+.55+i*1.15,1.24,0,m.black);}
   }else monitor(0,-.18,'WORKSTATION');
   for(let i=0;i<3;i++)B(.29,.006,.21,-w/2+.28+i*.12,.936,.25,m.paper,i*.22);
  }else if(kind==='pod'){
   C(2.0,.19,0,.11,0,m.darkSteel);C(1.8,.24,0,.3,0,m.steel);C(1.65,2.02,0,1.44,0,m.glass);
   C(1.8,.21,0,2.52,0,m.darkSteel);C(1.5,.19,0,2.71,0,m.steel);C(.46,.23,0,2.9,0,m.darkSteel);
   for(let i=0;i<6;i++){const a=i*Math.PI/3,xx=Math.cos(a)*.89,zz=Math.sin(a)*.89;B(.12,2.12,.12,xx,1.43,zz,m.steel,a);B(.17,.065,.17,xx,.48,zz,m.darkSteel,a);B(.17,.065,.17,xx,2.39,zz,m.darkSteel,a);}
   C(1.29,.055,0,.44,0,m.cyan);C(.69,.09,0,.49,0,m.darkSteel);
   B(.35,.46,.21,0,1.1,.91,m.darkSteel);L('VACANT','SEALED',0,1.15,1.025,.27,.25);
   B(.08,.07,.04,0,.89,1.035,m.amber);
  }else if(kind==='generator'){
   B(w,.17,d,0,.10,0,m.black);B(w-.16,1.16,d-.1,0,.78,0,m.darkSteel);
   B(w-.26,.18,d-.18,0,1.46,0,m.yellow);
   for(let i=0;i<8;i++)B((w-.4)/10,.63,.04,-w/2+.24+i*(w-.42)/8,1.04,d/2-.035,m.black);
   B(w-.24,.13,.12,0,.34,d/2-.035,m.steel);
   for(const side of [-1,1]){C(.27,.53,side*w*.3,1.72,-.14,m.steel);C(.32,.08,side*w*.3,2,-.14,m.darkSteel);}
   L('DISTRIBUTION','AUXILIARY POWER',0,.63,d/2+.002,Math.min(w-.3,1.5),.26,'warn');
  }else if(kind==='rack'||kind==='shelf'){
   const rack=kind==='rack';
   for(const i of [-1,1])for(const j of [-1,1])B(.085,2.62,.085,i*(w/2-.055),1.31,j*(d/2-.055),m.steel);
   for(let k=0;k<4;k++){const height=.15+k*.67;B(w,.075,d,0,height,0,m.darkSteel);
    for(let i=0;i<Math.max(2,Math.floor(w/.7));i++){
     const n=Math.max(2,Math.floor(w/.7)),xx=(i-(n-1)/2)*w/n;
     if(rack){
      B(w/n-.08,.48,d-.12,xx,height+.28,0,m.black);
      for(let j=0;j<4;j++)B(w/n-.15,.025,.04,xx,height+.13+j*.10,d/2-.04,m.steel);
      B(.055,.055,.035,xx+.12,height+.36,d/2-.016,(k+i)%4===0?m.amber:m.cyan);
     }else{
      const heightBox=.30+(i+k)%3*.07;
      B(w/n-.1,heightBox,d*.74,xx,height+.05+heightBox/2,0,(k+i)%3===0?m.blue:m.card);
      B(.07,heightBox+.003,d*.75,xx,height+.05+heightBox/2,0,m.paper);
     }
    }
   }
  }else if(kind==='cabinet'||kind==='locker'){
   B(w,2.05,d,0,1.025,0,m.lightSteel);
   const n=Math.max(1,Math.floor(w/.62));
   for(let i=0;i<n;i++){const xx=(i-(n-1)/2)*w/n;
    B(w/n-.055,1.85,.035,xx,1.08,d/2+.01,m.darkSteel);
    B(.07,.24,.07,xx+w/n*.30,1.09,d/2+.055,m.steel);
    for(let j=0;j<4;j++)B(w/n*.63,.025,.035,xx,1.71+j*.071,d/2+.037,m.black);
   }
  }else if(kind==='medical'||kind==='bench'){
   const bed=kind==='medical',h=bed?.78:.46;
   B(w,.13,d,0,h,0,m.steel);B(w-.09,.14,d-.09,0,h+.12,0,m.cushion);
   for(const i of [-1,1])for(const j of [-1,1])B(.09,h,.09,i*(w/2-.1),h/2,j*(d/2-.1),m.darkSteel);
   if(bed){B(w-.14,.12,.47,0,h+.23,-d/2+.31,m.white);for(const j of [-1,1])B(.06,.38,d*.71,j*w*.47,h+.25,0,m.steel);}
   else B(w,.38,.09,0,h+.37,-d/2+.06,m.cushion);
  }else if(kind==='cart'){
   for(const i of [-1,1])for(const j of [-1,1]){B(.045,.84,.045,i*(w/2-.07),.49,j*(d/2-.07),m.steel);C(.14,.06,i*(w/2-.07),.07,j*(d/2-.07),m.rubber,Math.PI/2);}
   for(const h of [.25,.57,.92])B(w,.045,d,0,h,0,m.lightSteel);
   B(.34,.25,.35,0,1.07,0,m.blue);B(.32,.04,.33,0,1.21,0,m.darkSteel);
  }else if(kind==='terminal'){
   B(w,.13,d,0,.07,0,m.black);B(.34,.97,.36,0,.64,0,m.darkSteel);B(w,.42,d*.74,0,1.25,0,m.steel);
   L('CHAMBER','REMOTE ACCESS',0,1.28,d*.38,w-.15,.32);
  }else{
   B(w,.78,d,0,.39,0,m.card);B(w+.04,.075,d+.04,0,.8,0,m.darkSteel);
   for(const i of [-1,1])B(.10,.82,d+.025,i*(w/2-.13),.41,0,m.steel);
   L('SUPPLIES','HANDLE WITH CARE',0,.49,d/2+.007,w-.28,.25,'warn');
  }
 }
 // A few distinct environmental details at fixed safe positions.
 if(!layout.level||layout.level===1){
 label('SECTOR ZERO','SUBLEVEL 01 · TRANSIT',5.5,2.67,8.13,3.7,.75,0,'white');
 label('CONTAINMENT','AUTHORIZED PERSONNEL ONLY',38,2.85,.135,4.25,.65,0,'warn');
 label('EXPERIMENTAL RESEARCH','LABORATORY 03',23,2.8,.14,3.8,.64,0,'white');
 label('EMERGENCY','EXIT ROUTE →',12.14,2.45,17.7,1.28,.42,Math.PI/2,'warn');
 }else label('SECTOR ZERO',layout.spec?.name.toUpperCase()??'SUBLEVEL',35.74,2.28,18,2.45,.54,-Math.PI/2,'white');
 for(const cam of layout.cameras??[]){
  const yaw=Math.atan2(cam.targetX-cam.x,cam.targetZ-cam.z);
  box(.08,.25,.09,cam.x,cam.y+.29,cam.z,m.steel);
  box(.34,.20,.23,cam.x,cam.y+.10,cam.z,m.darkSteel,yaw);
  const sn=Math.sin(yaw),co=Math.cos(yaw);
  box(.22,.14,.07,cam.x+sn*.14,cam.y+.10,cam.z+co*.14,m.blackGlass,yaw);
  box(.045,.045,.05,cam.x+sn*.16+.085,cam.y+.17,cam.z+co*.16,m.red,yaw);
 }
 const breaker=layout.interactables?.find(i=>i.kind==='breaker');
 if(breaker){
  box(.62,.91,.23,breaker.panelX,1.4,breaker.panelZ,m.darkSteel);
  box(.53,.77,.25,breaker.panelX,1.40,breaker.panelZ,m.lightSteel);
  label('POWER','BREAKER PANEL',breaker.panelX,1.63,breaker.panelZ+.134,.45,.24,0,'warn');
  box(.13,.23,.28,breaker.panelX,1.29,breaker.panelZ,m.black);
  box(.08,.12,.31,breaker.panelX,1.31,breaker.panelZ,m.amber);
  box(.38,.98,.35,breaker.panelX,.49,breaker.panelZ,m.darkSteel);box(.65,.075,.37,breaker.panelX,.038,breaker.panelZ,m.steel);
 }

 // Merge the static opaque meshes by material. Single-floor geometry is small
 // enough to trade some frustum granularity for a large draw-call reduction.
 const merged=new Map();
 for(const b of batches.values()){
  if(b.mat.transparent){
   const instance=new T.InstancedMesh(b.geo,b.mat,b.matrices.length);
   b.matrices.forEach((mt,i)=>instance.setMatrixAt(i,mt));instance.instanceMatrix.needsUpdate=true;instance.computeBoundingSphere();g.add(instance);continue;
  }
  if(!merged.has(b.mat.id))merged.set(b.mat.id,{mat:b.mat,parts:[],vertices:0,indices:0});
  const a=merged.get(b.mat.id);a.parts.push(b);a.vertices+=b.geo.attributes.position.count*b.matrices.length;a.indices+=b.geo.index.count*b.matrices.length;
 }
 for(const a of merged.values()){
  const pos=new Float32Array(a.vertices*3),normal=new Float32Array(a.vertices*3),uv=new Float32Array(a.vertices*2),ix=a.vertices>65535?new Uint32Array(a.indices):new Uint16Array(a.indices);
  let vAt=0,iAt=0;
  for(const b of a.parts){
   const p=b.geo.attributes.position.array,n=b.geo.attributes.normal.array,u=b.geo.attributes.uv.array,ind=b.geo.index.array,count=b.geo.attributes.position.count;
   for(const matrix of b.matrices){
    const e=matrix.elements,base=vAt;
    for(let k=0;k<count;k++,vAt++){
     const i=k*3,o=vAt*3,x=p[i],y=p[i+1],z=p[i+2],nx=n[i],ny=n[i+1],nz=n[i+2];
     pos[o]=e[0]*x+e[4]*y+e[8]*z+e[12];pos[o+1]=e[1]*x+e[5]*y+e[9]*z+e[13];pos[o+2]=e[2]*x+e[6]*y+e[10]*z+e[14];
     normal[o]=e[0]*nx+e[4]*ny+e[8]*nz;normal[o+1]=e[1]*nx+e[5]*ny+e[9]*nz;normal[o+2]=e[2]*nx+e[6]*ny+e[10]*nz;
     uv[vAt*2]=u[k*2];uv[vAt*2+1]=u[k*2+1];
    }
    for(const i of ind)ix[iAt++]=base+i;
   }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.BufferAttribute(normal,3));geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.setIndex(new T.BufferAttribute(ix,1));geo.computeBoundingSphere();g.add(new T.Mesh(geo,a.mat));
 }
 // A fixed light budget follows the viewer instead of creating 70 dynamic lights.
 const lights=Array.from({length:6},()=>{const l=new T.PointLight(0xffffff,0,13,2);scene.add(l);return l;});
 const flash=new T.SpotLight(0xe1ebdf,55,27,.42,.65,2);scene.add(flash,flash.target);
 const aim=new T.Vector3();let lastCell='',active=[],lastLight=0;
 function update(camera,time,flashlight=true,power='normal'){
  const emergency=power==='emergency',pos=camera.position,cell=Math.round(pos.x/2)+','+Math.round(pos.z/2)+','+power;
  for(const {d,halves} of doorPanels)for(const {half,side} of halves)half.position.x=side*(d.width/4+d.width*.51*d.open);
  hemi.intensity=emergency?.16:.41;ambient.intensity=emergency?.08:.13;
  for(const k of Object.keys(ZONES))materials['lamp'+k].emissiveIntensity=emergency?(k==='E'?.65:.015):1.8;
  if(cell!==lastCell||time-lastLight>1){lastCell=cell;lastLight=time;active=fixtures.filter(f=>!emergency||f.emergency).sort((a,b)=>(a.x-pos.x)**2+(a.z-pos.z)**2-(b.x-pos.x)**2-(b.z-pos.z)**2).slice(0,lights.length);}
  lights.forEach((light,i)=>{const f=active[i];if(!f){light.intensity=0;return;}light.position.set(f.x,f.y,f.z);light.color.setHex(f.tint);light.intensity=f.power*(emergency?.65:1)*(.97+.03*Math.sin(time*.8+f.phase));});
  camera.getWorldDirection(aim);flash.position.copy(pos);flash.position.y-=.09;flash.target.position.copy(pos).addScaledVector(aim,10);flash.intensity=flashlight?55:0;
 }
 return {group:g,update,fixtures,lights,signs,doorPanels,stats:{batches:batches.size,drawMeshes:g.children.length,instances:[...batches.values()].reduce((a,b)=>a+b.matrices.length,0),fixtures:fixtures.length,signs:signs.length}};
}
