import {ARENA,RAMPS,BLOCKS} from './drive-core.mjs';
export function createWorld(T,scene,renderer){
 const rng=(()=>{let n=23173;return()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296);})();
 const tex=(w,h,fn)=>{const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;};
 const asphalt=tex(256,256,(g,w,h)=>{let d=g.createImageData(w,h);for(let i=0;i<d.data.length;i+=4){let v=62+(rng()-.5)*21;d.data.set([v,v+2,v+5,255],i);}g.putImageData(d,0,0);for(let i=0;i<250;i++){g.fillStyle=rng()<.5?'#34383c':'#4d5051';g.fillRect(rng()*w,rng()*h,1+rng()*2,1);}});
 asphalt.wrapS=asphalt.wrapT=T.RepeatWrapping;asphalt.repeat.set(100,130);asphalt.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 const mat=(color,roughness=.8,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const em=(color,intensity=.9)=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,roughness:.45});
 const stone=mat(0x646a70),road=mat(0x9a9c9d,.94);road.map=asphalt;const apron=mat(0x404950),white=mat(0xc7d0d3),yellow=mat(0xe0b249),dark=mat(0x24292d),steel=mat(0x414c55,.6,.55),rail=mat(0x7d8c93,.55,.45),amber=em(0xffa537,.8),cyan=em(0x62d6ed,.85),red=mat(0xb54d40),blue=mat(0x345f7b),pale=mat(0xb5b7af),black=mat(0x1c2024);
 const boxGeo=new T.BoxGeometry(1,1,1),batches=new Map(),tmp=new T.Object3D();
 function box(x,y,z,w,h,d,m,ry=0){if(!batches.has(m))batches.set(m,[]);tmp.position.set(x,y,z);tmp.rotation.set(0,ry,0);tmp.scale.set(w,h,d);tmp.updateMatrix();batches.get(m).push(tmp.matrix.clone());}
 function flush(){for(const [m,items] of batches){const mesh=new T.InstancedMesh(boxGeo,m,items.length);items.forEach((v,i)=>mesh.setMatrixAt(i,v));mesh.computeBoundingSphere();scene.add(mesh);}batches.clear();}
 function mesh(geo,m,x=0,y=0,z=0){let o=new T.Mesh(geo,m);o.position.set(x,y,z);scene.add(o);return o;}
 scene.background=new T.Color(0x9eafbd);scene.fog=new T.FogExp2(0x9eafbd,.0028);
 scene.add(new T.HemisphereLight(0xe3efff,0x5b5250,2.15));const sun=new T.DirectionalLight(0xffd0a1,2.7);sun.position.set(-112,165,-85);scene.add(sun);
 // Far terrain and original skyline silhouettes.
 mesh(new T.PlaneGeometry(2500,2500),mat(0x65716c),0,-.075,0).rotation.x=-Math.PI/2;
 const hillmat=mat(0x72828a);for(let i=0;i<25;i++){let a=i/25*Math.PI*2,r=510+rng()*130,peak=35+rng()*67;let hill=mesh(new T.ConeGeometry(75+rng()*82,peak,5),hillmat,Math.sin(a)*r,peak/2-5,Math.cos(a)*r);hill.rotation.y=rng()*Math.PI;}
 for(let i=0;i<48;i++){let a=i/48*Math.PI*2,r=330+rng()*115,h=10+rng()*46;box(Math.sin(a)*r,h/2,Math.cos(a)*r,10+rng()*15,h,14+rng()*16,stone);}
 let p=mesh(new T.PlaneGeometry(ARENA.halfX*2,ARENA.halfZ*2),road,0,0,0);p.rotation.x=-Math.PI/2;
 const hx=ARENA.halfX,hz=ARENA.halfZ;
 // Broad perimeter loop, painted pit lanes, runway center lines, staging grids.
 const paint=(x,z,w,d,m=white,ry=0)=>box(x,.018,z,w,.024,d,m,ry);
 for(const x of [-153,153]){paint(x,0,.23,435,yellow);paint(x+(x<0?11:-11),0,.15,435);for(let z=-207;z<208;z+=15)paint(x+(x<0?5:-5),z,.16,7);}
 for(const z of [-211,211]){paint(0,z,320,.22,yellow);paint(0,z+(z<0?10:-10),320,.14);for(let x=-147;x<148;x+=15)paint(x,z+(z<0?5:-5),7,.16);}
 for(const x of [-99,-53,-18,18,55,103]){paint(x,0,.13,370,white);for(let z=-180;z<=180;z+=20)paint(x+1.4,z,.12,5,white);}
 for(let z=-185;z<=185;z+=14)paint(0,z,.2,7,yellow);
 for(let i=0;i<7;i++){paint(-12+i*4,159,2.2,6,white);paint(-12+i*4,164,2.2,.22,yellow);}
 for(let i=0;i<18;i++){paint(-25+i*2.8,143,1.34,1.34,i%2?white:dark);paint(-25+i*2.8,144.4,1.34,1.34,i%2?dark:white);}
 // Crash barriers, fence posts and illuminated track edge.
 for(let z=-hz+3;z<hz;z+=6){for(const s of [-1,1]){box(s*(hx-.65),.44,z,1.25,.88,5.76,Math.round(z/6)%2?stone:pale);box(s*(hx+.12),1.58,z,.12,2.3,.12,rail);box(s*(hx+.15),1.7,z,.055,.28,5.99,steel);if(Math.round(z/6)%4===0)box(s*(hx-.72),.97,z,.3,.13,.75,amber);}}
 for(let x=-hx+3;x<hx;x+=6){for(const s of [-1,1]){box(x,.44,s*(hz-.65),5.76,.88,1.25,Math.round(x/6)%2?stone:pale);box(x,1.58,s*(hz+.12),.12,2.3,.12,rail);box(x,1.7,s*(hz+.15),5.99,.28,.055,steel);if(Math.round(x/6)%4===0)box(x,.97,s*(hz-.72),.75,.13,.3,amber);}}
 // The ramp geometry exactly follows the collision height field.
 for(let j=0;j<RAMPS.length;j++){let {x,z,w,len,h}=RAMPS[j],left=x-w/2,right=x+w/2,end=z-len;
 const vs=[left,0,z,right,0,z,right,h,end,left,h,end,left,0,end,right,0,end];const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(vs,3));geom.setIndex([0,1,2,0,2,3,3,2,5,3,5,4,0,3,4,1,5,2,0,4,5,0,5,1]);geom.computeVertexNormals();mesh(geom,steel);
 for(let i=0;i<14;i++){let u=(i+.5)/14,bar=mesh(new T.BoxGeometry(w-.25,.035,.14),i%3===0?yellow:rail,x,u*h+.025,z-u*len);bar.rotation.x=Math.atan(h/len);}
 for(let s of [-1,1]){let side=mesh(new T.BoxGeometry(.18,.055,Math.hypot(len,h)),amber,x+s*(w/2-.15),h/2+.05,z-len/2);side.rotation.x=Math.atan(h/len);box(x+s*(w/2+.7),.55,end,.32,1.1,.32,cyan);}
 paint(x,z+3,w,.25,yellow);paint(x,z+6,.24,5,yellow);
 }
 function sign(text,sub,x,y,z,w,h,ry=0){
 const texture=tex(768,256,(g,W,H)=>{g.fillStyle='#1e2931';g.fillRect(0,0,W,H);g.fillStyle='#f6b34d';g.fillRect(0,0,13,H);g.fillStyle='#e9f5f9';g.font='bold 92px Arial';g.fillText(text,37,112,W-70);g.fillStyle='#9db9c8';g.font='bold 30px Arial';g.fillText(sub,40,178,W-75);g.fillStyle='#f6b34d';g.fillRect(37,208,W-74,6);});const m=new T.MeshBasicMaterial({map:texture});let a=mesh(new T.PlaneGeometry(w,h),m,x,y,z);a.rotation.y=ry;
 }
 for(const b of BLOCKS){
 const {x,z,w,d,h,kind}=b;
 if(kind==='garage'){
 box(x,h/2,z,w,h,d,stone);box(x,h+.2,z,w+.8,.4,d+.8,dark);box(x,h-.75,z,w+.03,.25,d+.03,yellow);
 const face=x<0?1:-1;
 for(let i=0;i<5;i++){let zz=z-d/2+(i+.5)*d/5;box(x+face*(w/2+.08),3,zz,.19,5.8,9.5,black);for(let k=0;k<11;k++)box(x+face*(w/2+.20),.55+k*.48,zz,.065,.42,9.1,rail);box(x+face*(w/2+.27),6.2,zz,.30,.18,7.3,cyan);box(x+face*(w/2+.14),7.45,zz,.12,1.05,8.8,dark);for(let v=-3;v<=3;v+=1.5)box(x+face*(w/2+.22),7.45,zz+v,.05,.76,1.29,blue);}
 for(let zz=z-d/2+8;zz<z+d/2;zz+=15){box(x,h+.7,zz,6,.95,4,steel);for(let i=-2;i<=2;i++)box(x+i*.9,h+1.25,zz,.44,.15,3.5,black);}
 sign(x<0?'WEST GARAGE':'EAST GARAGE','OVERDRIVE  /  SERVICE',x+face*(w/2+.32),h-1,z,12,3.6,face*Math.PI/2);
 }else if(kind==='containers'){
 for(let i=0;i<3;i++){let xx=x-w/2+(i+.5)*w/3;for(let j=0;j<2;j++){let zz=z-d/2+(j+.5)*d/2;let co=(i+j)%3===0?red:(i+j)%3===1?blue:pale;box(xx,h/4,zz,w/3-.2,h/2,d/2-.2,co);box(xx,h*.75,zz,w/3-.5,h/2,d/2-.5,i%2?blue:co);for(let k=-4;k<=4;k++)box(xx+k*w/31,h/2,zz+d/4-.1,.16,h-.2,.09,steel);}}
 }else{box(x,h/2,z,w,h,d,stone);box(x,h+.04,z,w+.2,.08,d+.2,dark);for(let i=0;i<Math.floor(w/2);i++){box(x-w/2+i*2+1,.7,z+d/2+.03,1,.5,.12,i%2?yellow:black);box(x-w/2+i*2+1,.7,z-d/2-.03,1,.5,.12,i%2?yellow:black);}}
 }
 // Industrial cranes beyond the track, floodlights that mark the corners.
 for(const [x,z] of [[-192,-166],[193,103],[-205,79]]){box(x,13,z,2.2,26,2.2,steel);box(x,26,z,34,2.0,2.5,yellow);box(x+15,18,z,.12,15,.12,black);box(x+15,10.3,z,2.6,.5,1.8,steel);for(let y=2;y<25;y+=2)box(x,y,z,2.5,.13,2.5,yellow);}
 for(const [x,z] of [[-161,-198],[161,-198],[-161,198],[161,198],[-166,0],[166,0]]){box(x,6,z,.3,12,.3,steel);box(x,12,z,4,.35,.7,steel);for(let j=-1;j<=1;j++)box(x+j*1.3,11.8,z,1.0,.5,.8,cyan);}
 // Start gantry and distinct arena signage.
 for(const s of [-1,1]){box(s*26,4.8,135,1.2,9.6,1.5,steel);box(s*26,.28,135,3,.56,3,stone);}
 box(0,9.5,135,53,1.0,1.8,steel);sign('OVERDRIVE','FREESTYLE  /  INDUSTRIAL CIRCUIT',0,9.6,136,27,5.0);
 for(let i=-2;i<=2;i++)box(i*2.6,8.75,136.1,1.23,.25,.29,amber);
 sign('RAMP 02','STUNT STRIP  /  FREE DRIVE',0,2.6,-218,19,5);
 flush();
 return {scene};
}
