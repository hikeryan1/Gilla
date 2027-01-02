import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const pi=Math.PI;
let seed=27503;
const rnd=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
const range=(a,b)=>a+(b-a)*rnd();
const col=x=>new T.Color(x);
function texture(type){
 const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d'),n=512;
 if(type==='marble'||type==='darkMarble'){
  const dark=type==='darkMarble',im=g.createImageData(n,n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const fx=x/n,fy=y/n;
   const wave=Math.sin((fx*2.3+fy*1.6+0.13*Math.sin(fy*13)+.025*Math.cos(fx*37))*pi*2);
   const vein=Math.exp(-Math.abs(wave)*16)*49+Math.exp(-Math.abs(Math.sin((fx*4.3+fy*3.8+.11*Math.sin(fx*20))*pi*2))*45)*16;
   const noise=range(-5,5)+Math.sin(fx*34+fy*24)*3,base=dark?45:226;
   let value=base+noise+(dark?vein*.7:-vein*.72),k=(y*n+x)*4;
   im.data[k]=value+(dark?10:9);im.data[k+1]=value+(dark?5:3);im.data[k+2]=value-(dark?2:9);im.data[k+3]=255;
  }g.putImageData(im,0,0);
 }else if(type==='wood'){
  const im=g.createImageData(n,n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const grain=9*Math.sin(x*.23+Math.sin(y*.022)*.8)+3*Math.sin(x*.91+Math.sin(y*.04))+range(-4,4),k=(y*n+x)*4;
   im.data[k]=90+grain;im.data[k+1]=51+grain*.7;im.data[k+2]=30+grain*.45;im.data[k+3]=255;
  }g.putImageData(im,0,0);for(let x of [0,255,511]){g.fillStyle='#321d13';g.fillRect(x,0,2,n);}
 }else if(type==='carpet'||type==='fabric'){
  const im=g.createImageData(n,n),fabric=type==='fabric';
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   let v=range(-11,11)+((x+y)%3)*3,k=(y*n+x)*4;
   if(fabric){im.data[k]=185+v;im.data[k+1]=172+v;im.data[k+2]=146+v;}else{im.data[k]=45+v;im.data[k+1]=78+v;im.data[k+2]=72+v;}
   im.data[k+3]=255;
  }g.putImageData(im,0,0);
  if(!fabric){g.strokeStyle='#c6ab75';g.lineWidth=2;for(let a of [17,23,35,42])g.strokeRect(a,a,n-2*a,n-2*a);
   g.strokeStyle='#8b9a7a';g.lineWidth=1.8;for(let y=65;y<465;y+=42)for(let x=65;x<465;x+=42){g.beginPath();g.moveTo(x,y-12);g.lineTo(x+12,y);g.lineTo(x,y+12);g.lineTo(x-12,y);g.closePath();g.stroke();}}
 }
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t;
}
function mat(color,roughness=.6,other={}){return new T.MeshStandardMaterial({color,roughness,...other});}
function roundedGeometry(w,h,d,b=.08){
 const r=Math.min(b,w*.44,h*.44,d*.44),s=new T.Shape(),x=-w/2+r,y=-h/2+r,W=w-2*r,H=h-2*r;
 s.moveTo(x,y);s.lineTo(x+W,y);s.lineTo(x+W,y+H);s.lineTo(x,y+H);s.closePath();
 const geo=new T.ExtrudeGeometry(s,{depth:Math.max(.001,d-2*r),bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:r,bevelThickness:r,curveSegments:2});geo.translate(0,0,-(d-2*r)/2);geo.computeVertexNormals();return geo;
}
export function buildHotel(scene,quality='High'){
 seed=27503;
 const stat=new T.Group();stat.name='Grand Aurelia architecture';scene.add(stat);
 const obstacles=[],interactions=[],M={};
 M.cream=mat(0xe4d9c3,.63);M.plaster=mat(0xbfb6a1,.83);M.dark=mat(0x252824,.66);M.wood=mat(0xffffff,.46,{map:texture('wood')});M.marble=mat(0xffffff,.27,{map:texture('marble')});M.darkMarble=mat(0xc4bda7,.24,{map:texture('darkMarble')});M.brass=mat(0xc5a05a,.25,{metalness:.72});M.gold=mat(0xe6ba6d,.32,{metalness:.42});M.glass=mat(0x8eafb4,.17,{transparent:true,opacity:.29,metalness:.25,depthWrite:false});M.light=mat(0xfdf0cd,.25,{emissive:0xffdf9c,emissiveIntensity:1.6});M.crystal=mat(0xf6ebd6,.14,{metalness:.22,transparent:true,opacity:.58,depthWrite:false});M.forest=mat(0x456c62,.87,{map:texture('fabric')});M.ivory=mat(0xf0e0c4,.88,{map:texture('fabric')});M.sepia=mat(0x8a7058,.78,{map:texture('fabric')});M.carp=mat(0xffffff,.96,{map:texture('carpet')});M.black=mat(0x303332,.4);M.white=mat(0xded9cd,.5);M.green=mat(0x376348,.72);M.green2=mat(0x658c55,.78);M.terra=mat(0x7e5a38,.72);M.sky=mat(0xa8c6d1,1,{emissive:0x607e8f,emissiveIntensity:.28});
 let modelCount=0;
 function mesh(geo,m,x,y,z,parent=stat,rotation=0,cast=true){
  const q=new T.Mesh(geo,m);q.position.set(x,y,z);q.rotation.y=rotation;q.castShadow=cast&&!m.transparent;q.receiveShadow=true;parent.add(q);modelCount++;return q;
 }
 function box(w,h,d,x,y,z,m,p=stat,r=0,cast=true){return mesh(new T.BoxGeometry(w,h,d),m,x,y,z,p,r,cast);}
 function rb(w,h,d,x,y,z,m,p=stat,r=0,b=.08){return mesh(roundedGeometry(w,h,d,b),m,x,y,z,p,r);}
 function cyl(rt,rb,h,x,y,z,m,p=stat,seg=16){return mesh(new T.CylinderGeometry(rt,rb,h,seg),m,x,y,z,p);}
 function sphere(rx,ry,rz,x,y,z,m,p=stat){const q=mesh(new T.SphereGeometry(1,12,9),m,x,y,z,p);q.scale.set(rx,ry,rz);return q;}
 function tube(r1,r2,a,b,m,p=stat){const v=new T.Vector3(...b).sub(new T.Vector3(...a));const q=cyl(r2,r1,v.length(),(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,m,p,12);q.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return q;}
 function group(x,y,z,r=0,p=stat){const g=new T.Group();g.position.set(x,y,z);g.rotation.y=r;p.add(g);return g;}
 function obstacle(x,z,w,d){obstacles.push({x,z,w,d});}
 function surfaceText(text,w,h,color='#e5ce9b',bg='#27231c',sub=''){
  const c=document.createElement('canvas');c.width=768;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,768,256);ctx.strokeStyle='#b69a60';ctx.lineWidth=4;ctx.strokeRect(10,10,748,236);ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 48px Georgia';ctx.fillText(text,384,sub?102:128);if(sub){ctx.font='24px Georgia';ctx.fillText(sub,384,168);}
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return new T.MeshStandardMaterial({map:tex,roughness:.7,emissive:0x33291c,emissiveIntensity:.16});
 }
 function sign(text,w,h,x,y,z,r=0,sub=''){return box(w,h,.045,x,y,z,surfaceText(text,w,h,'#ead1a0','#2d3029',sub),stat,r,false);}
 // Floor: individually laid marble slabs with brass inlay, borders and rugs.
 box(36,.35,50,0,-.175,-1,M.cream,stat,0,false);
 for(let z=-24;z<=22;z+=2.4)for(let x=-16.8;x<=17;x+=2.4){
  const isBorder=Math.abs(x)>14.3||z<-21.5||z>20;
  box(2.37,.035,2.37,x,.01,z,isBorder?M.darkMarble:M.marble,stat,0,false);
 }
 for(const x of [-7.25,7.25,-15,15])box(.052,.045,47,x,.035,-1,M.brass,stat,0,false);
 for(const z of [-23,21.5,-10.5,10.5])box(30,.045,.052,0,.036,z,M.brass,stat,0,false);
 box(5.5,.035,11.8,0,.048,12.1,M.carp,stat,0,false);
 for(const x of [-11.8,11.8])box(9.3,.036,14,x,.05,1.5,M.carp,stat,0,false);
 // Tall structural enclosure. Layered wall paneling, cornices and illuminated sections.
 box(.6,11.9,50,-18,5.95,-1,M.cream);box(.6,11.9,50,18,5.95,-1,M.cream);
 box(36,11.9,.6,0,5.95,-26,M.cream);
 // Front facade with grand glass entrance through a low wall and window frames.
 box(36,.85,.58,0,.42,24,M.darkMarble);box(36,1.6,.56,0,11.1,24,M.cream);
 for(let x=-16;x<=16;x+=4){box(.3,10,.5,x,5.5,24,M.darkMarble);if(x<16)box(3.7,9.1,.045,x+2,5.35,24,M.glass,stat,0,false);}
 box(36,.14,.4,0,4.3,23.7,M.brass);
 // City outside, no copied skyline.
 box(130,.1,38,0,-.15,43,M.plaster,stat,0,false);
 for(let x=-40;x<42;x+=7){const h=range(6,23),z=range(36,45),w=range(4.6,6.8);box(w,h,6,x,h/2,z,M.sky);for(let y=2;y<h-1;y+=2.6)for(let u=-w/2+.7;u<w/2-.4;u+=1.4)box(.78,.85,.035,x+u,y,z-3.025,M.dark,stat,0,false);}
 // Ceiling with recessed rectangular coffers and layered crown molding.
 box(36.6,.5,50.6,0,12.1,-1,M.cream);
 for(let z=-22;z<=22;z+=7.3)box(35.3,.45,.30,0,11.72,z,M.wood);
 for(const x of [-15,-7.3,0,7.3,15])box(.30,.45,49,x,11.72,-1,M.wood);
 for(let z=-19;z<=20;z+=7.3)for(let x of [-11,-3.6,3.6,11]){
  box(6.55,.11,6.45,x,11.67,z,M.plaster);box(5.9,.12,5.85,x,11.59,z,M.cream);
  for(let q of [-1,1]){box(5.65,.07,.07,x,11.515,z+q*2.8,M.light,stat,0,false);box(.07,.07,5.65,x+q*2.8,11.515,z,M.light,stat,0,false);}
 }
 for(const x of [-17.45,17.45]){
  box(.25,.4,50,x,11.38,-1,M.wood);box(.28,.1,50,x,11.1,-1,M.brass);
  box(.22,.8,50,x,.4,-1,M.darkMarble);box(.24,.09,50,x,.82,-1,M.brass);
  for(let z=-23;z<23;z+=4.8){
   const r=x<0?pi/2:-pi/2;
   const p=group(x- Math.sign(x)*.04,0,z,r);
   box(4.45,3.6,.14,0,2.65,0,M.wood,p);
   box(3.92,3.04,.11,0,2.65,.1,M.cream,p);
   for(let j of [-1,1]){box(.045,3.23,.05,j*2.04,2.65,.18,M.brass,p);box(4.14,.05,.05,0,2.65+j*1.63,.18,M.brass,p);}
   box(3.85,4.8,.12,0,7.4,.03,M.plaster,p);
   box(3.2,3.9,.06,0,7.4,.13,M.cream,p);
   if(Math.abs(z%9.6)<3){box(.16,1.25,.15,0,5.1,.25,M.brass,p);cyl(.15,.21,.67,0,5.28,.39,M.light,p);box(.53,.10,.53,0,4.94,.41,M.gold,p);}
  }
 }
 // Grand columns: fluted brass details and contrasting dark stone bases.
 for(const x of [-7.2,7.2])for(const z of [-16,-3,10]){
  const p=group(x,0,z);
  box(1.68,.36,1.68,0,.18,0,M.darkMarble,p);box(1.38,.15,1.38,0,.44,0,M.brass,p);
  cyl(.57,.64,9.94,0,5.48,0,M.marble,p,24);
  for(let i=0;i<16;i++){const a=2*pi*i/16;cyl(.028,.032,9.5,Math.cos(a)*.61,5.48,Math.sin(a)*.61,M.brass,p,6);}
  box(1.28,.22,1.28,0,10.55,0,M.brass,p);box(1.55,.35,1.55,0,10.83,0,M.cream,p);box(1.8,.14,1.8,0,11.1,0,M.wood,p);
  obstacle(x,z,1.68,1.68);
 }
 // Mezzanine facade with glass balustrade; future upper-floor access.
 for(const side of [-1,1]){
  const x=side*14.1;box(7.3,.55,42,x,5.7,-3,M.cream);box(.22,.26,42,x-side*3.75,5.55,-3,M.wood);box(.16,.10,42,x-side*3.85,5.75,-3,M.brass);
  for(let z=-23;z<=17;z+=2.6){box(.055,1.16,2.5,x-side*3.76,6.58,z,M.glass,stat,0,false);box(.12,1.24,.12,x-side*3.76,6.58,z+1.3,M.brass);}
  box(.14,.12,42,x-side*3.76,7.23,-3,M.brass);
 }
 // Back wall centerpiece: radial crest, a tiered oak reception counter.
 box(18,10.7,.35,0,5.4,-25.55,M.wood);
 box(15.8,8.6,.21,0,5.05,-25.29,M.darkMarble);
 for(const x of [-7.7,7.7])box(.085,8.7,.05,x,5.05,-25.13,M.brass);
 for(const y of [.75,9.35])box(15.5,.085,.05,0,y,-25.13,M.brass);
 const crest=group(0,7.8,-25.05);
 for(let i=0;i<24;i++){const a=i*2*pi/24;const q=box(.035,.89,.045,Math.sin(a)*1.04,Math.cos(a)*1.04,0,M.gold,crest);q.rotation.z=-a;}
 const ring=mesh(new T.TorusGeometry(.75,.035,8,40),M.brass,0,0,.025,crest);sign('GRAND AURELIA',7.8,1.25,0,5.53,-24.96,0,'HOTEL  ·  EST. 1928');
 rb(12.6,1.30,2.05,0,.65,-17.7,M.wood,stat,0,.19);rb(13.05,.18,2.27,0,1.41,-17.7,M.marble,stat,0,.07);
 box(12.7,.13,2.07,0,.12,-17.7,M.brass);
 for(let x=-5.8;x<=5.8;x+=1.45){box(1.23,.98,.065,x,.8,-16.637,M.darkMarble);box(1.34,.045,.07,x,1.27,-16.58,M.gold);}
 for(const y of [.35,1.3])box(12.6,.055,.07,0,y,-16.57,M.brass);
 for(let x of [-4,0,4]){
  const a=group(x,1.52,-17.55);box(.52,.04,.30,0,.04,0,M.black,a);box(.055,.40,.055,0,.25,0,M.black,a);
  rb(.61,.38,.07,0,.56,0,M.black,a,0,.026);box(.55,.32,.014,0,.56,.045,mat(0x253c3e,.55,{emissive:0x274949,emissiveIntensity:.35}),a);
  box(.44,.025,.14,0,.055,.39,M.black,a);
  cyl(.12,.14,.035,.61,.05,.26,M.brass,a);sphere(.1,.075,.1,.61,.12,.26,M.gold,a);
 }
 obstacle(0,-17.7,13.0,2.28);
 interactions.push({x:0,z:-15.8,label:'Reception',message:'Welcome to the Grand Aurelia. The lobby is open for exploration; guest floors are still being prepared.'});
 // Elevator alcoves at both sides of reception.
 for(const x of [-12.45,12.45]){
  box(4.5,4.9,.24,x,2.45,-25.1,M.darkMarble);
  box(3.55,4.15,.10,x,2.08,-24.9,M.brass);
  for(const side of [-1,1]){box(1.63,3.91,.12,x+side*.83,1.99,-24.78,M.wood);box(.035,3.87,.06,x+side*1.57,2,-24.69,M.gold);}
  box(.055,3.95,.06,x,2,-24.69,M.dark);
  sign('LIFT',1.2,.42,x,4.65,-24.71);
  box(.23,.71,.11,x+2,1.44,-24.73,M.brass);sphere(.073,.073,.041,x+2,1.55,-24.63,M.light);
  interactions.push({x,z:-22.7,label:'Elevator',message:'Upper floors are not open in this lobby prototype.'});
 }
 // Architectural paintings, custom abstract decoration.
 function painting(x,z,r){
  const p=group(x,2.95,z,r),c=document.createElement('canvas');c.width=384;c.height=512;const g=c.getContext('2d');
  g.fillStyle='#d9c4a2';g.fillRect(0,0,384,512);
  const colors=['#536967','#99754f','#b9a678','#2c3d36','#e4d6b9'];for(let i=0;i<25;i++){g.fillStyle=colors[i%colors.length];g.globalAlpha=range(.35,.93);g.beginPath();g.ellipse(range(15,380),range(0,512),range(30,128),range(35,160),range(0,pi),0,2*pi);g.fill();}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;box(1.76,2.26,.10,0,0,0,M.brass,p);box(1.64,2.14,.12,0,0,.04,M.wood,p);box(1.47,1.98,.035,0,0,.12,mat(0xffffff,.93,{map:t}),p,0,false);
 }
 painting(-17.18,-13,pi/2);painting(17.18,-13,-pi/2);painting(-17.18,12,pi/2);painting(17.18,12,-pi/2);
 // Upholstered seating. Bevelled cushions, independent seams, metal legs and pillows.
 function sofa(x,z,r,material,width=3.45){
  const p=group(x,0,z,r);const d=1.13;
  rb(width,.27,d,0,.32,0,material,p,0,.10);box(width-.22,.07,.91,0,.17,0,M.wood,p);
  for(let xx of [-width/2+.24,width/2-.24])for(let zz of [-.38,.38])cyl(.045,.035,.24,xx,.12,zz,M.brass,p);
  rb(width-.18,.75,.27,0,.89,-.43,material,p,0,.12);
  for(let q of [-1,1])rb(.30,.58,1.08,q*(width/2-.14),.73,0,material,p,0,.11);
  const n=width>3?3:2,w=(width-.66)/n;
  for(let i=0;i<n;i++){const xx=-(width-.66)/2+w/2+i*w;rb(w-.026,.23,.84,xx,.57,.05,material,p,0,.09);rb(w-.035,.51,.15,xx,.95,-.31,material,p,0,.07);}
  for(let q of [-1,1]){const pillow=rb(.46,.44,.20,q*(width/2-.52),.94,-.16,M.ivory,p,0,.084);pillow.rotation.z=q*.18;pillow.rotation.x=-.15;}
  obstacle(x,z,Math.abs(Math.cos(r))*width+Math.abs(Math.sin(r))*d,Math.abs(Math.sin(r))*width+Math.abs(Math.cos(r))*d);
 }
 function chair(x,z,r,material){
  const p=group(x,0,z,r);
  rb(1.02,.23,.96,0,.4,0,material,p,0,.11);rb(.91,.76,.27,0,.78,-.39,material,p,0,.12);
  for(let q of [-1,1]){
   rb(.21,.38,.91,q*.43,.72,0,material,p,0,.09);
   for(let v of [-1,1])tube(.035,.04,[q*.35,.04,v*.33],[q*.31,.31,v*.28],M.brass,p);
  }
  rb(.74,.18,.67,0,.58,.06,material,p,0,.07);
  obstacle(x,z,1.14,1.14);
 }
 function flowerVase(x,y,z,p=stat){
  cyl(.13,.19,.37,x,y+.18,z,M.terra,p,18);
  for(let i=0;i<9;i++){const a=i*2.39,dx=Math.cos(a)*range(.10,.28),dz=Math.sin(a)*range(.10,.28),h=range(.44,.72);tube(.012,.012,[x,y+.25,z],[x+dx,y+h,z+dz],M.green,p);sphere(.09,.065,.09,x+dx,y+h,z+dz,i%3?M.ivory:M.gold,p);}
 }
 function table(x,z,radius=.72){
  const p=group(x,0,z);cyl(radius,radius,.058,0,.61,0,M.marble,p,24);cyl(radius+.018,radius+.018,.034,0,.56,0,M.brass,p,24);
  for(let i=0;i<4;i++){let a=i*pi/2;const xx=Math.cos(a)*radius*.65,zz=Math.sin(a)*radius*.65;tube(.03,.046,[xx,.04,zz],[xx*.72,.56,zz*.72],M.brass,p);}
  flowerVase(.18,.64,-.06,p);box(.25,.035,.34,-.22,.66,.04,M.dark,p,-.2);box(.22,.015,.31,-.22,.685,.04,M.ivory,p,-.2);
  obstacle(x,z,radius*2,radius*2);
 }
 function floorLamp(x,z){
  cyl(.28,.34,.075,x,.045,z,M.brass);cyl(.035,.038,1.72,x,.94,z,M.brass);cyl(.30,.42,.48,x,1.92,z,M.ivory);cyl(.25,.25,.06,x,1.68,z,M.light);
 }
 function plant(x,z,scale=1){
  const p=group(x,0,z);p.scale.setScalar(scale);
  cyl(.48,.39,.78,0,.39,0,M.darkMarble,p,18);cyl(.50,.50,.08,0,.79,0,M.brass,p,18);cyl(.44,.44,.035,0,.83,0,M.terra,p);
  for(let i=0;i<14;i++){let a=i*2.399,dx=Math.cos(a)*range(.24,.72),dz=Math.sin(a)*range(.24,.72),h=range(1.15,2.45);tube(.018,.012,[0,.79,0],[dx,h,dz],M.green,p);
   const leaf=sphere(.15,.048,range(.35,.58),dx,h,dz,i%2?M.green:M.green2,p);leaf.rotation.y=a+pi/2;leaf.rotation.x=range(-.65,.65);}
  obstacle(x,z,1.03*scale,1.03*scale);
 }
 for(const side of [-1,1]){
  const x=side*12.3;
  sofa(x,-5.5,0,M.forest);sofa(x,8.8,pi,M.forest);
  chair(x-2.15,1,pi/2,M.ivory);chair(x+2.15,1,-pi/2,M.ivory);
  table(x,0.7,.88);floorLamp(x-2.6,-5.7);floorLamp(x+2.6,8.7);
  plant(side*16,-9,1.35);plant(side*16,11.1,1.3);plant(side*15.7,-19.2,1.1);
  table(x,-8.5,.42);
 }
 // Decorative benches at entrance, luggage cart and luggage.
 for(const side of [-1,1]){
  const x=side*10.9,z=19;const p=group(x,0,z);
  rb(3.15,.26,.92,0,.64,0,M.sepia,p,0,.09);box(3.05,.09,.80,0,.43,0,M.wood,p);
  for(const k of [-1,1])for(const v of [-1,1])tube(.04,.055,[k*1.3,.02,v*.3],[k*1.3,.43,v*.3],M.brass,p);
  obstacle(x,z,3.15,.92);
  plant(side*16.3,20.5,1.25);
 }
 const luggage=group(-14.2,0,-16.4,.2);
 box(1.25,.17,.8,0,.18,0,M.wood,luggage);
 for(let x of [-.48,.48])for(let z of [-.3,.3]){sphere(.13,.13,.08,x,.10,z,M.black,luggage);tube(.035,.035,[x,.3,z],[x,2.04,z],M.brass,luggage);}
 tube(.042,.042,[-.51,2.04,.3],[.51,2.04,.3],M.brass,luggage);
 rb(.6,.79,.42,-.25,.68,0,M.sepia,luggage,0,.055);rb(.49,.69,.34,.34,.6,.04,M.forest,luggage,0,.055);
 box(.28,.065,.06,-.25,1.12,0,M.brass,luggage);
 obstacle(-14.2,-16.4,1.4,.9);
 // Center floral arrangement, Art Deco pedestal and tiered chandelier.
 const center=group(0,0,-5.5);
 cyl(1.17,1.32,.11,0,.06,0,M.darkMarble,center,28);cyl(.36,.66,.90,0,.57,0,M.wood,center,24);
 cyl(1.13,1.13,.12,0,1.09,0,M.marble,center,32);cyl(.54,.33,.83,0,1.56,0,M.darkMarble,center,24);
 for(let i=0;i<28;i++){const a=i*2.4,rr=range(.22,.87),h=range(2.0,2.8),xx=Math.sin(a)*rr,zz=Math.cos(a)*rr;tube(.013,.009,[0,1.73,0],[xx,h,zz],M.green,center);sphere(.12,.10,.12,xx,h,zz,i%4===0?M.gold:M.ivory,center);}
 obstacle(0,-5.5,2.7,2.7);
 function chandelier(x,z,scale=1){
  const p=group(x,0,z);p.scale.set(scale,1,scale);
  cyl(.09,.09,1.85,0,10.35,0,M.brass,p);
  cyl(1.5,1.50,.12,0,9.37,0,M.brass,p,40);
  for(const [r,y,n] of [[2.4,9.0,34],[1.8,8.4,28],[1.15,7.84,20]]){
   const ring=mesh(new T.TorusGeometry(r,.054,8,56),M.brass,0,y,0,p);ring.rotation.x=pi/2;
   for(let i=0;i<n;i++){let a=i*2*pi/n,xx=Math.cos(a)*r,zz=Math.sin(a)*r;
    tube(.012,.012,[xx,y+.12,zz],[xx*.7,9.45,zz*.7],M.brass,p);
    cyl(.077,.092,.094,xx,y-.08,zz,M.gold,p,10);const gem=mesh(new T.OctahedronGeometry(.12),M.crystal,xx,y-.28-range(.01,.22),zz,p);gem.scale.y=range(1.7,2.6);
    if(i%3===0)sphere(.09,.11,.09,xx,y-.045,zz,M.light,p);
   }
  }sphere(.18,.29,.18,0,7.30,0,M.crystal,p);
 }
 chandelier(0,-7.5,1.05);chandelier(0,10.2,.82);
 // Ambient fill, daylight, warm practicals. One shadow light for mobile efficiency.
 scene.background=new T.Color(0xd0cbbd);
 scene.fog=new T.FogExp2(0xd2c9b8,.006);
 scene.add(new T.HemisphereLight(0xeaf2ff,0x9b8366,2.1));
 const key=new T.DirectionalLight(0xfff0d5,2.7);key.position.set(-9,18,20);key.castShadow=true;key.shadow.mapSize.set(quality==='High'?2048:1024,quality==='High'?2048:1024);Object.assign(key.shadow.camera,{left:-22,right:22,top:24,bottom:-24,near:1,far:75});key.shadow.bias=-.00041;key.shadow.normalBias=.035;key.shadow.radius=3;key.target.position.set(0,0,-3);scene.add(key,key.target);
 const backFill=new T.DirectionalLight(0xffdec0,.75);backFill.position.set(5,10,-15);scene.add(backFill);
 for(const z of [-17,-4,10]){const l=new T.PointLight(0xffd9a0,quality==='High'?100:72,22,2);l.position.set(0,7,z);scene.add(l);}
 // Bake static geometry by common material; transparency remains individual.
 stat.updateMatrixWorld(true);const batches=new Map(),transparent=[];
 stat.traverse(o=>{if(!o.isMesh)return;if(o.material.transparent){transparent.push(o);return;}
  const k=o.material.uuid+'|'+o.castShadow;let row=batches.get(k);if(!row){row={material:o.material,casts:o.castShadow,geos:[]};batches.set(k,row);}
  let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);row.geos.push(g);
 });
 const baked=new T.Group();baked.name='Batched original hotel models';
 for(const row of batches.values()){const geo=mergeGeometries(row.geos,false);if(geo){const q=new T.Mesh(geo,row.material);q.castShadow=row.casts;q.receiveShadow=true;baked.add(q);}row.geos.forEach(g=>g.dispose());}
 for(const q of transparent)scene.attach(q);
 scene.remove(stat);scene.add(baked);
 return {obstacles,interactions,key,modelCount,batches:baked.children.length};
}
