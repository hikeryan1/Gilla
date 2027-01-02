import * as T from 'three';
const mat=(color,roughness=.75)=>new T.MeshStandardMaterial({color,roughness});
const cache=new Map();
function palette(suit,skin,hair,shirt=0xe6e2d7){
 const key=[suit,skin,hair,shirt].join(':');
 if(!cache.has(key))cache.set(key,{suit:mat(suit,.78),lapel:mat(new T.Color(suit).multiplyScalar(1.23),.7),skin:mat(skin,.8),hair:mat(hair,.82),shirt:mat(shirt,.88),tie:mat(0x9b6948,.72),shoe:mat(0x1b1c1b,.3),eye:mat(0x282322,.48),white:mat(0xe9dfd4,.7),metal:mat(0xa78956,.32)});
 return cache.get(key);
}
export function createCharacter({suit=0x273638,skin=0xc39171,hair=0x332b24,shirt=0xf0e9de,scale=1}={}){
 const P=palette(suit,skin,hair,shirt),root=new T.Group();root.scale.setScalar(scale);
 function part(geo,m,x,y,z,p){const q=new T.Mesh(geo,m);q.position.set(x,y,z);q.castShadow=true;q.receiveShadow=true;p.add(q);return q;}
 const ell=(x,y,z,rx,ry,rz,m,p)=>{const q=part(new T.SphereGeometry(1,14,10),m,x,y,z,p);q.scale.set(rx,ry,rz);return q;};
 const box=(x,y,z,w,h,d,m,p)=>part(new T.BoxGeometry(w,h,d),m,x,y,z,p);
 function tapered(x,y,z,top,bottom,h,m,p,depth=1){const q=part(new T.CylinderGeometry(top,bottom,h,12),m,x,y,z,p);q.scale.z=depth;return q;}
 const hips=new T.Group();hips.position.y=.97;root.add(hips);
 ell(0,.03,0,.18,.13,.105,P.suit,hips);
 const torso=new T.Group();torso.position.y=1.05;root.add(torso);
 tapered(0,.25,.008,.23,.16,.49,P.suit,torso,.61);
 ell(0,.46,0,.23,.085,.13,P.suit,torso);
 box(0,.37,-.133,.116,.26,.028,P.shirt,torso);
 const tie=box(0,.36,-.157,.036,.22,.014,P.tie,torso);tie.rotation.z=.03;
 box(0,.488,-.151,.061,.058,.026,P.tie,torso);
 for(let s of [-1,1]){
  const lap=box(s*.095,.365,-.134,.063,.29,.031,P.lapel,torso);lap.rotation.z=s*-.23;
  ell(s*.182,.414,0,.080,.087,.105,P.suit,torso);
  box(s*.125,.21,-.112,.106,.021,.023,P.lapel,torso);
 }
 for(let y of [.20,.11])ell(0,y,-.116,.016,.016,.013,P.shoe,torso);
 tapered(0,.548,0,.067,.078,.13,P.skin,torso,.93);
 const head=new T.Group();head.position.set(0,.64,0);torso.add(head);
 ell(0,.095,-.003,.119,.155,.11,P.skin,head);
 ell(0,.048,-.015,.105,.112,.096,P.skin,head);
 ell(0,.183,.018,.125,.094,.115,P.hair,head);
 ell(-.06,.13,.063,.061,.09,.055,P.hair,head);ell(.06,.13,.063,.061,.09,.055,P.hair,head);
 for(const s of [-1,1]){ell(s*.119,.081,0,.024,.048,.024,P.skin,head);ell(s*.046,.107,-.101,.032,.011,.009,P.white,head);ell(s*.046,.107,-.109,.011,.012,.005,P.eye,head);ell(s*.047,.129,-.103,.035,.007,.008,P.hair,head);}
 ell(0,.071,-.112,.021,.031,.024,P.skin,head);ell(0,.022,-.101,.035,.006,.009,P.eye,head);
 const arms=[],legs=[],knees=[];
 for(let s of [-1,1]){
  let arm=new T.Group();arm.position.set(s*.225,.425,0);arm.rotation.z=s*.13;torso.add(arm);arms.push(arm);
  ell(0,-.03,0,.077,.079,.078,P.suit,arm);tapered(0,-.15,0,.071,.055,.27,P.suit,arm,.94);
  const elbow=new T.Group();elbow.position.y=-.287;arm.add(elbow);elbow.rotation.x=-.13;
  ell(0,0,0,.053,.054,.05,P.suit,elbow);tapered(0,-.115,0,.054,.043,.232,P.suit,elbow,.9);tapered(0,-.231,0,.047,.047,.032,P.shirt,elbow,.86);
  ell(0,-.275,0,.045,.074,.032,P.skin,elbow);ell(-s*.033,-.26,-.016,.019,.043,.022,P.skin,elbow);
  const leg=new T.Group();leg.position.set(s*.093,0,0);hips.add(leg);legs.push(leg);
  tapered(0,-.21,0,.089,.065,.43,P.suit,leg,.95);
  const knee=new T.Group();knee.position.y=-.416;leg.add(knee);knees.push(knee);
  ell(0,-.025,0,.066,.071,.065,P.suit,knee);tapered(0,-.215,0,.065,.048,.405,P.suit,knee,.86);
  ell(0,-.45,-.065,.067,.065,.14,P.shoe,knee);box(0,-.49,-.065,.127,.027,.251,P.shoe,knee);
 }
 let phase=0,blend=0;
 function animate(dt,speed=0,look=0){
  blend+=(Math.min(1,speed/2.1)-blend)*Math.min(1,dt*10);phase+=dt*(2.1+speed*2.0);
  hips.position.y=.965+Math.abs(Math.sin(phase))*blend*.037;
  torso.position.y=1.05+Math.abs(Math.sin(phase))*blend*.037+Math.sin(phase*.54)*.004;
  torso.rotation.z=Math.sin(phase)*blend*.021;head.rotation.y+= (look-head.rotation.y)*Math.min(1,dt*6);
  for(let i=0;i<2;i++){const a=Math.sin(phase+i*Math.PI)*blend;legs[i].rotation.x=a*.58;knees[i].rotation.x=Math.max(0,-a)*.66;arms[i].rotation.x=-a*.39;arms[i].rotation.z=(i?1:-1)*(.13+blend*.035);}
 }
 return {root,animate};
}
