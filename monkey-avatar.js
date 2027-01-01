import {detailedArmSamples} from './halls-arm-motion.js?v=1';
// Original moss-colored ape mesh. No external models or textures.
// Continuous swept arm and finger surfaces share a compact material set.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const MONKEY_SHOULDER={x:.31,y:1.13,z:.06};
export const FINGER_LENGTHS=[.128,.154,.146,.111];
export function fingerShape(length,curl,splay=0,planted=false){
 const c=planted?0:clamp(curl,0,1),angles=planted?[0,0,0]:[.015+.85*c,.035+1.65*c,.075+2.05*c],weights=[.43,.34,.23],p=[{x:0,y:0,z:0}];
 const lateral=clamp(splay*(.90-.65*c),-.6,.6),axial=Math.sqrt(1-lateral*lateral);
 for(let i=0;i<3;i++){const a=angles[i],last=p.at(-1),d=length*weights[i];p.push({x:last.x+lateral*d,y:last.y-Math.sin(a)*d*axial,z:last.z-Math.cos(a)*d*axial});}
 return p;
}
// Sample a smooth rounded corner between bones while retaining the endpoints.
export function armSamples(a,b,c){
 const mix=(p,q,t)=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t});
 const start=mix(a,b,.83),end=mix(b,c,.17),points=[],radii=[];
 for(let i=0;i<=5;i++){const t=i/5;points.push(mix(a,start,t));radii.push(.139-.036*t+.010*Math.sin(t*Math.PI));}
 for(let i=1;i<=4;i++){const t=i/4;points.push(mix(mix(start,b,t),mix(b,end,t),t));radii.push(.103+.003*t);}
 for(let i=1;i<=6;i++){const t=i/6;points.push(mix(end,c,t));radii.push(.106-.038*t+.011*Math.sin(t*Math.PI));}
 return {points,radii};
}
export function createMonkeyAvatar(T,{detailed=false}={}){
 const group=new T.Group(),body=new T.Group(),head=new T.Group();group.add(body,head);
 const mat=(color,emissive='#263d17',emissiveIntensity=.12)=>new T.MeshStandardMaterial({color,roughness:.94,emissive,emissiveIntensity});
 const fur=mat('#648f39'),darkFur=mat('#4b702f'),belly=mat('#b4bc8b','#454b2b',.08),face=mat('#a7af80','#393c20',.10),earMat=mat('#7b8755'),pad=mat('#78934e'),eyeWhite=mat('#f2d68b','#a27b37',.08),pupil=mat('#272924','#10110b',.02),nose=mat('#4a4d34'),mouth=mat('#44482e'),highlight=new T.MeshBasicMaterial({color:'#fff7c9'});
 const sphere=new T.SphereGeometry(1,22,16);
 // A subtle uneven fur gradient baked into vertex colors (no texture downloads).
 const furGeo=sphere.clone(),positions=furGeo.attributes.position,color=new Float32Array(positions.count*3);
 for(let i=0;i<positions.count;i++){const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i),n=.91+.055*Math.sin(37*x+18*y)*Math.sin(43*z-29*y)+.035*y;color.set([n,n,n],i*3);}
 furGeo.setAttribute('color',new T.BufferAttribute(color,3));const texturedFur=fur.clone();texturedFur.vertexColors=true;
 const ell=(parent,m,x,y,z,sx,sy,sz,rot=0,geo=sphere)=>{const mesh=new T.Mesh(geo,m);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.rotation.z=rot;parent.add(mesh);return mesh;};
 // Compact legless locomotion avatar, with actual connected torso silhouette.
 ell(body,texturedFur,0,.78,.08,.338,.49,.257,0,furGeo);
 ell(body,belly,0,.74,-.119,.208,.303,.086);
 ell(body,fur,0,1.17,.063,.20,.17,.18);
 for(const s of [-1,1])ell(body,texturedFur,s*.272,1.116,.065,.157,.172,.149,-s*.12,furGeo);
 // Head is excluded from the first-person camera, not removed from the avatar.
 // Distinct rounded brow, ochre eyes, broad cheeks and a small closed muzzle.
 ell(head,texturedFur,0,1.405,.025,.283,.288,.238,0,furGeo);
 for(const s of [-1,1]){
  ell(head,darkFur,s*.270,1.43,.045,.101,.125,.067,s*.17,furGeo);
  ell(head,earMat,s*.282,1.43,-.004,.063,.091,.023,s*.17);
  ell(head,face,s*.104,1.426,-.179,.13,.14,.068,s*.1);
  ell(head,eyeWhite,s*.104,1.46,-.233,.064,.073,.031,s*.10);
  ell(head,pupil,s*.104,1.456,-.260,.037,.046,.013,s*.10);
  ell(head,highlight,s*.104-.012,1.479,-.271,.010,.013,.005);
  ell(head,darkFur,s*.104,1.535,-.199,.091,.030,.041,-s*.15);
 }
 ell(head,face,0,1.325,-.204,.165,.106,.105);
 ell(head,nose,0,1.373,-.294,.064,.035,.021);
 for(const s of [-1,1])ell(head,mouth,s*.025,1.365,-.312,.013,.009,.004);
 ell(head,mouth,0,1.286,-.287,.078,.012,.009);
 // Two swept back little tufts establish an original silhouette.
 ell(head,fur,-.06,1.678,.048,.071,.069,.072,-.34,furGeo);
 ell(head,darkFur,.038,1.675,.087,.052,.056,.061,.32);
 head.traverse(o=>o.layers.set(1));
 function sweep(rings,segments,material){
  const count=rings*segments,geo=new T.BufferGeometry(),pos=new Float32Array(count*3),normal=new Float32Array(count*3),indices=[];
  for(let i=0;i<rings-1;i++)for(let j=0;j<segments;j++){const a=i*segments+j,b=i*segments+(j+1)%segments,c=(i+1)*segments+j,d=(i+1)*segments+(j+1)%segments;indices.push(a,b,c,b,d,c);}
  for(let j=1;j<segments-1;j++)indices.push(0,j+1,j,(rings-1)*segments,(rings-1)*segments+j,(rings-1)*segments+j+1);
  geo.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));geo.setAttribute('normal',new T.BufferAttribute(normal,3).setUsage(T.DynamicDrawUsage));geo.setIndex(indices);
  if(material.vertexColors){const colors=new Float32Array(count*3);for(let i=0;i<rings;i++)for(let j=0;j<segments;j++){const t=i/Math.max(1,rings-1),v=.87+.09*Math.sin(t*Math.PI)+.043*Math.sin(j*3.7+i*1.9)+.029*Math.cos(i*4.8-j*2.1);colors.set([v,v*.99,v*.96],(i*segments+j)*3);}geo.setAttribute('color',new T.BufferAttribute(colors,3));}
  const mesh=new T.Mesh(geo,material);mesh.frustumCulled=false;
  function set(points,radii,flatten=1){
   let n=new T.Vector3();
   const a=new T.Vector3(),b=new T.Vector3(),t=new T.Vector3(),p=new T.Vector3(),rad=new T.Vector3();
   for(let i=0;i<rings;i++){
    a.copy(points[Math.max(0,i-1)]);b.copy(points[Math.min(rings-1,i+1)]);t.subVectors(b,a).normalize();
    if(i===0)n.set(Math.abs(t.x)<.8?1:0,Math.abs(t.x)<.8?0:1,0);
    n.addScaledVector(t,-n.dot(t));
    if(n.lengthSq()<.0001){n.set(0,0,1);n.addScaledVector(t,-n.dot(t));}
    if(n.lengthSq()<.0001)n.set(0,1,0);
    n.normalize();b.crossVectors(t,n).normalize();
    const r=radii[i],flat=Array.isArray(flatten)?flatten[i]:flatten;p.copy(points[i]);
    for(let j=0;j<segments;j++){
     const q=2*Math.PI*j/segments,cos=Math.cos(q),sin=Math.sin(q),k=(i*segments+j)*3;
     rad.copy(n).multiplyScalar(cos).addScaledVector(b,sin*flat);
     pos[k]=p.x+rad.x*r;pos[k+1]=p.y+rad.y*r;pos[k+2]=p.z+rad.z*r;
     rad.copy(n).multiplyScalar(cos).addScaledVector(b,sin/flat).normalize();normal[k]=rad.x;normal[k+1]=rad.y;normal[k+2]=rad.z;
    }
   }
   geo.attributes.position.needsUpdate=true;geo.attributes.normal.needsUpdate=true;
  }
  return {mesh,set};
 }
 const rigs={};
 for(const side of ['left','right']){
  const s=side==='left'?1:-1,skin=detailed?texturedFur:fur,arm=sweep(detailed?25:16,detailed?20:14,skin),hand=new T.Group(),fingers=[];
  group.add(arm.mesh,hand);
  // Palm tapers into wrist; finger roots overlap the palm without exposed seams.
  const palm=sweep(9,detailed?20:16,skin);
  palm.set([.035,.010,-.015,-.044,-.073,-.106,-.137,-.164,-.184].map(z=>({x:0,y:0,z})),
    detailed?[.067,.075,.083,.093,.103,.104,.098,.083,.039]:[.053,.067,.073,.082,.091,.093,.087,.073,.035],detailed?[.80,.88,.76,.64,.55,.50,.48,.47,.54]:[.96,.98,.86,.72,.62,.55,.54,.52,.58]);
  hand.add(palm.mesh);
  ell(hand,pad,0,-.035,-.084,.069,.019,.076);
  for(let i=0;i<4;i++){
   const finger=sweep(10,detailed?12:10,skin),baseX=(i-1.5)*(detailed?.051:.046),baseZ=-.145+Math.abs(i-1.5)*.012;
   finger.mesh.position.set(baseX,0,baseZ);hand.add(finger.mesh);
   if(detailed)ell(hand,skin,baseX,.010,baseZ+.018,.028,.025,.036,0,furGeo);
   fingers.push({finger,length:FINGER_LENGTHS[s===1?3-i:i]*(detailed?1.06:1),splay:(i-1.5)*.085,curlBias:(Math.abs(i-1.5)*.04),rad:[.022,.023,.022,.021,.020,.019,.018,.016,.012,.003]});
  }
  const thumb=sweep(10,detailed?12:10,skin);thumb.mesh.position.set(s*(detailed?.079:.067),-.005,-.042);hand.add(thumb.mesh);
  ell(hand,fur,s*(detailed?.073:.064),-.006,-.053,.036,.038,.058,s*.26);
  const contact=ell(group,new T.MeshBasicMaterial({color:'#d6f4ad',transparent:true,opacity:.75}),0,0,0,.025,.025,.025);contact.visible=false;
  const shadow=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:'#171c13',transparent:true,opacity:.20,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
  shadow.rotation.x=-Math.PI/2;shadow.scale.set(.115,.158,1);shadow.visible=false;group.add(shadow);
  const shadeOffset=new T.Vector3(0,0,-.10);
  const rotation=new T.Quaternion(),targetQuat=new T.Quaternion(),matrix=new T.Matrix4(),axisZ=new T.Vector3(),axisX=new T.Vector3(),axisY=new T.Vector3(),up=new T.Vector3(0,1,0);let closed=-1,spread=1,initial=true,wasPlanted=false;const lastPalmUp=new T.Vector3(0,1,0),projectedUp=new T.Vector3();const twist=new T.Quaternion(),twistAxis=new T.Vector3(0,0,1);
  const resample=(points)=>{const output=[];for(let j=0;j<10;j++){const t=j/9*3,i=Math.min(2,Math.floor(t)),f=t-i;const a=points[i],b=points[i+1];output.push({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,z:a.z+(b.z-a.z)*f});}return output;};
  function update(solved,grip,dt,active,surfaceNormal=null,roll,animation=null){
   const {shoulder,elbow,wrist}=solved,{points,radii,flatten}=detailed?detailedArmSamples(shoulder,elbow,wrist):armSamples(shoulder,elbow,wrist);
   arm.set(points,radii,flatten??1);
   hand.position.copy(wrist);
   axisZ.copy(elbow).sub(wrist).normalize();
   const anticipate=detailed&&animation?.normal&&animation.normalWeight>.002;
   if(surfaceNormal||anticipate){
    if(surfaceNormal)axisY.copy(surfaceNormal).normalize();else{axisY.copy(lastPalmUp).lerp(animation.normal,animation.normalWeight);if(axisY.lengthSq()<.002)axisY.copy(animation.normal);axisY.normalize();}
    axisZ.addScaledVector(axisY,-axisZ.dot(axisY));
    if(axisZ.lengthSq()<.018){axisZ.set(0,0,1);axisZ.addScaledVector(axisY,-axisZ.dot(axisY));if(axisZ.lengthSq()<.018){axisZ.set(1,0,0);axisZ.addScaledVector(axisY,-axisZ.dot(axisY));}}
    axisZ.normalize();
   }else{
    axisY.copy(up).addScaledVector(axisZ,-up.dot(axisZ));
    // Near vertical, preserve the previous palm frame. Hard switching to
    // another axis was causing apparent 180-degree wrist flips.
    projectedUp.copy(lastPalmUp).addScaledVector(axisZ,-lastPalmUp.dot(axisZ));
    if(projectedUp.lengthSq()<.001){projectedUp.set(0,0,-1);projectedUp.addScaledVector(axisZ,-projectedUp.dot(axisZ));}
    if(axisY.lengthSq()<.002)axisY.copy(projectedUp);
    else{const blend=clamp(axisY.lengthSq()/.18,0,1);axisY.normalize();projectedUp.normalize();if(axisY.dot(projectedUp)<0)axisY.negate();axisY.lerp(projectedUp,1-blend);}
   }
   const planted=!!(surfaceNormal&&surfaceNormal.y>.8);
   if(planted){axisZ.lerp(up.set(0,0,1),.45).normalize();up.set(0,1,0);}
   axisY.normalize();axisX.crossVectors(axisY,axisZ).normalize();axisY.crossVectors(axisZ,axisX).normalize();lastPalmUp.copy(axisY);
   matrix.makeBasis(axisX,axisY,axisZ);targetQuat.setFromRotationMatrix(matrix);
   if(!surfaceNormal&&Number.isFinite(roll))targetQuat.multiply(twist.setFromAxisAngle(twistAxis,Math.max(-1.3,Math.min(1.3,roll))));
   if(initial||surfaceNormal){rotation.copy(targetQuat);initial=false;}else rotation.slerp(targetQuat,1-Math.exp(-Math.max(.001,dt)*25));
   hand.quaternion.copy(rotation);
   const goal=planted?0:grip?.82:detailed?(animation?.curl??.23):.13;const curl=closed<0?goal:closed+(goal-closed)*(1-Math.exp(-Math.max(.001,dt)*22));
   const nextSpread=detailed?spread+((animation?.spread??1)-spread)*(1-Math.exp(-Math.max(.001,dt)*18)):1;
   if(closed<0||Math.abs(curl-closed)>.003||Math.abs(nextSpread-spread)>.003||planted!==wasPlanted){
    closed=curl;spread=nextSpread;wasPlanted=planted;
    for(const f of fingers){
     f.finger.mesh.position.y=planted?-.031:0;
     f.finger.set(resample(fingerShape(f.length,Math.min(1,curl+f.curlBias),f.splay*spread,planted)),f.rad,.91);
    }
    // Mirrored opposable thumb, with rounded tip and two bending joints.
    thumb.mesh.position.y=planted?-.021:-.005;
    const tp=[{x:0,y:0,z:0},{x:s*.043,y:-.007,z:-.028},{x:s*(.064-.018*curl),y:-.012-.02*curl,z:-.062},{x:s*(.070-.036*curl),y:-.014-.045*curl,z:-.095}];
    thumb.set(resample(tp),[.029,.027,.025,.023,.021,.020,.018,.015,.010,.002],.93);
   }
   shadow.visible=planted;
   if(planted){shadow.position.copy(shadeOffset).applyQuaternion(rotation).add(new T.Vector3(wrist.x,wrist.y,wrist.z));shadow.position.y=wrist.y-.054;shadow.rotation.z=Math.atan2(axisZ.x,axisZ.z);}
   contact.visible=!!active&&!surfaceNormal;contact.position.copy(wrist);contact.position.y+=.13;
  }
  rigs[side]={hand,arm,update,contact};
 }
 return {group,body,head,rigs};
}
