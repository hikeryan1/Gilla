export function createCarView(T,scene){
 const mat=(color,roughness=.65,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const paint=mat(0x255977,.27,.72),trim=mat(0x11181d,.6,.15),leather=mat(0x242a2d,.9),carbon=mat(0x313c44,.52,.28),rubber=mat(0x131517,.98),rim=mat(0x9faeb5,.34,.72),accent=mat(0xf7a936,.42,.15);
 const glowing=(color,intensity)=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,roughness:.4});
 const headlight=glowing(0xd7f5ff,1.4),tail=glowing(0xff2923,.95),amber=glowing(0xffaa27,.8);
 const root=new T.Group(),chassis=new T.Group();root.add(chassis);scene.add(root);
 function obj(parent,geometry,m,x=0,y=0,z=0){const mesh=new T.Mesh(geometry,m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;}
 function box(parent,x,y,z,w,h,d,m){return obj(parent,new T.BoxGeometry(w,h,d),m,x,y,z);}
 function beam(parent,a,b,r,m){const p=new T.Vector3(...a),q=new T.Vector3(...b),v=q.clone().sub(p);const o=obj(parent,new T.CylinderGeometry(r,r,v.length(),8),m);o.position.copy(p.add(q).multiplyScalar(.5));o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return o;}
 // Original sports coupe: contoured hood, wide fenders, lower doors and rear deck.
 const sections=[[-2.30,.78,.60,.39],[-2.05,.99,.79,.29],[-1.40,1.02,.86,.28],[-.72,1.00,.87,.29],[.68,1.02,.89,.29],[1.52,1.04,.92,.28],[2.02,.91,.86,.34],[2.22,.76,.64,.38]];
 let coords=[],idx=[];for(const [z,w,top,bottom] of sections){coords.push(-w,bottom,z,-w,top-.11,z,-w*.76,top,z,w*.76,top,z,w,top-.11,z,w,bottom,z);}
 for(let i=0;i<sections.length-1;i++)for(let j=0;j<5;j++){let a=i*6+j,b=a+6;idx.push(a,b,a+1,a+1,b,b+1);}
 idx.push(0,1,2,0,2,3,0,3,5,3,4,5);let n=(sections.length-1)*6;idx.push(n,n+2,n+1,n,n+3,n+2,n,n+5,n+3,n+3,n+5,n+4);
 let geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(coords,3));geom.setIndex(idx);geom.computeVertexNormals();
 const bodyMaterial=paint.clone();bodyMaterial.side=T.DoubleSide;obj(chassis,geom,bodyMaterial);
 // The body roof over the cabin is open visually from the driver's seat; raised floor and door skin enclose it.
 box(chassis,0,.31,0,1.86,.09,4.19,trim);box(chassis,0,.42,-2.24,1.68,.16,.14,trim);
 box(chassis,0,.59,-2.26,1.08,.20,.065,trim);
 for(const s of [-1,1]){box(chassis,s*.70,.66,-2.21,.38,.13,.12,headlight);box(chassis,s*.79,.52,2.12,.35,.12,.09,tail);box(chassis,s*.91,.38,0,.15,.12,3.98,trim);box(chassis,s*.94,.95,-.08,.17,.18,1.4,leather);}
 const roof=obj(chassis,new T.BoxGeometry(1.43,.075,1.54),paint,0,1.60,.16);roof.rotation.x=.01;
 for(const s of [-1,1]){
  beam(chassis,[s*.91,.95,-.79],[s*.68,1.59,-.57],.039,trim);
  beam(chassis,[s*.94,.91,1.03],[s*.68,1.59,.90],.060,trim);
  beam(chassis,[s*.67,1.58,-.57],[s*.67,1.58,.89],.035,trim);
  beam(chassis,[s*.93,.95,-.76],[s*.93,.95,.98],.04,trim);
  box(chassis,s*1.10,1.03,-.67,.27,.12,.25,paint);box(chassis,s*1.18,1.035,-.55,.14,.08,.02,rim);
  box(chassis,s*.71,.96,1.7,.08,.19,.18,trim);
 }
 box(chassis,0,1.05,1.84,1.96,.11,.28,paint);box(chassis,0,.38,2.27,1.65,.12,.17,trim);
 // Wheels steer separately from their rolling hubs.
 const wheels=[];for(let s of [-1,1])for(let z of [-1.38,1.42]){
 let piv=new T.Group();piv.position.set(s*.99,.39,z);chassis.add(piv);
 let roll=new T.Group();piv.add(roll);
 const tire=obj(roll,new T.CylinderGeometry(.395,.395,.28,24),rubber);tire.rotation.z=Math.PI/2;
 let hub=obj(roll,new T.CylinderGeometry(.265,.265,.294,20),rim);hub.rotation.z=Math.PI/2;
 const inner=obj(roll,new T.CylinderGeometry(.192,.192,.302,16),trim);inner.rotation.z=Math.PI/2;
 for(let i=0;i<5;i++){let a=i*Math.PI*2/5,o=box(roll,s*.156,Math.cos(a)*.135,Math.sin(a)*.135,.035,.21,.048,rim);o.rotation.x=a;}
 const axle=obj(roll,new T.CylinderGeometry(.076,.076,.31,12),accent);axle.rotation.z=Math.PI/2;
 wheels.push({piv,roll,front:z<0});
 }
 // Detailed dashboard, seats, steering wheel and instruments.
 const dash=box(chassis,0,.975,-.79,1.79,.20,.38,leather);dash.rotation.x=-.09;
 box(chassis,0,.865,-.60,1.68,.15,.12,carbon);
 box(chassis,0,.90,-.35,.24,.27,.57,carbon);
 box(chassis,.02,1.085,-.58,.32,.10,.035,trim);
 for(let i=0;i<4;i++){box(chassis,.46,1.01,-.60,.37,.025,.055,trim); }
 for(const s of [-1,1]){
 const seatX=s*.45;box(chassis,seatX,.91,.45,.54,.12,.59,leather);
 const back=box(chassis,seatX,1.16,.78,.50,.55,.15,leather);back.rotation.x=-.13;
 box(chassis,seatX,1.47,.82,.32,.19,.13,carbon);
 box(chassis,seatX-.24,1.0,.48,.065,.20,.49,carbon);box(chassis,seatX+.24,1.0,.48,.065,.20,.49,carbon);
 }
 const wheel=new T.Group();wheel.position.set(-.44,1.095,-.37);wheel.rotation.x=-.24;chassis.add(wheel);
 obj(wheel,new T.TorusGeometry(.178,.025,10,36),rubber);
 for(const [x,y,angle] of [[-.09,0,Math.PI/2],[.09,0,Math.PI/2],[0,-.09,0]]){let spoke=box(wheel,x,y,0,.047,.15,.032,carbon);spoke.rotation.z=angle;}
 obj(wheel,new T.CylinderGeometry(.065,.065,.048,16),trim).rotation.x=Math.PI/2;
 box(wheel,0,0,.031,.057,.028,.005,accent);
 const gaugeCanvas=document.createElement('canvas');gaugeCanvas.width=512;gaugeCanvas.height=184;
 const ctx=gaugeCanvas.getContext('2d'),gaugeTexture=new T.CanvasTexture(gaugeCanvas);gaugeTexture.colorSpace=T.SRGBColorSpace;
 const gaugePanel=obj(chassis,new T.PlaneGeometry(.45,.162),new T.MeshBasicMaterial({map:gaugeTexture}),-.44,1.135,-.575);gaugePanel.rotation.x=-.16;
 box(chassis,-.44,1.224,-.61,.52,.045,.14,trim);
 let lastGauge='';
 function updateGauge(c){const speed=Math.round(c.speed*3.6),n=Math.round(c.boost),key=speed+'|'+c.gear+'|'+n+'|'+c.engine;if(key===lastGauge)return;lastGauge=key;ctx.fillStyle='#0d151c';ctx.fillRect(0,0,512,184);ctx.fillStyle='#60d9ed';ctx.font='bold 21px Arial';ctx.fillText('OVERDRIVE',20,29);ctx.fillStyle='#f0f7f9';ctx.font='bold 82px Arial';ctx.fillText(String(speed).padStart(2,'0'),16,116);ctx.font='bold 24px Arial';ctx.fillStyle='#a3bec9';ctx.fillText('KM/H',22,150);ctx.fillStyle='#ffb84e';ctx.font='bold 70px Arial';ctx.fillText(c.engine?String(c.gear):'N',378,107);ctx.font='bold 20px Arial';ctx.fillText('GEAR',381,143);ctx.fillStyle='#293a44';ctx.fillRect(166,161,330,10);ctx.fillStyle='#61d9ed';ctx.fillRect(166,161,330*n/100,10);gaugeTexture.needsUpdate=true;}
 // Functional center rear-view mirror. App refreshes it at a lower rate.
 const mirrorTarget=new T.WebGLRenderTarget(384,112,{depthBuffer:true});
 mirrorTarget.texture.repeat.x=-1;mirrorTarget.texture.offset.x=1;
 const mirror=obj(chassis,new T.PlaneGeometry(.37,.108),new T.MeshBasicMaterial({map:mirrorTarget.texture}),0,1.50,-.57);
 box(chassis,0,1.50,-.59,.40,.13,.028,trim);
 const lightStrip=[];for(const s of [-1,1]){const o=box(chassis,s*.83,.66,-2.23,.15,.11,.10,amber);lightStrip.push(o);}
 const shadowCanvas=document.createElement('canvas');shadowCanvas.width=128;shadowCanvas.height=256;const sc=shadowCanvas.getContext('2d');sc.translate(64,128);sc.scale(1,1.9);const g2=sc.createRadialGradient(0,0,4,0,0,62);g2.addColorStop(0,'rgba(0,0,0,.62)');g2.addColorStop(1,'rgba(0,0,0,0)');sc.fillStyle=g2;sc.fillRect(-64,-70,128,140);
 const shadow=new T.Mesh(new T.PlaneGeometry(3.25,5.7),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;scene.add(shadow);
 let spin=0;const rearCamera=new T.PerspectiveCamera(75,384/112,.08,230);let frame=0;
 function update(c,dt,signals={}){root.position.set(c.x,c.y,c.z);root.rotation.y=-c.yaw;chassis.rotation.x=c.pitch;spin-=c.forwardSpeed*dt/.395;for(const w of wheels){w.roll.rotation.x=spin;w.piv.rotation.y=w.front?-c.steer*.48:0;}wheel.rotation.z=-c.steer*1.05;shadow.position.set(c.x,.04,c.z);shadow.rotation.z=-c.yaw;shadow.material.opacity=c.air?.35:1;tail.emissiveIntensity=signals.braking?2.8:.8;headlight.emissiveIntensity=signals.lights?2.8:.25;for(let i=0;i<2;i++)lightStrip[i].visible=signals.indicator===(i===0?'left':'right')&&Math.floor(performance.now()/300)%2===0;updateGauge(c);root.updateMatrixWorld(true);}
 function mirrorRender(renderer,scene,c,enabled){if(!enabled||frame++%7!==0)return;const old=renderer.getRenderTarget();rearCamera.position.set(c.x-Math.sin(c.yaw)*1.9,c.y+1.36,c.z+Math.cos(c.yaw)*1.9);rearCamera.rotation.set(0,Math.PI-c.yaw,0,'YXZ');root.visible=false;renderer.setRenderTarget(mirrorTarget);renderer.render(scene,rearCamera);renderer.setRenderTarget(old);root.visible=true;}
 return {root,chassis,update,mirrorRender};
}
