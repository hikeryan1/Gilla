// Camera rate joystick, anchored when a single hand makes the circle.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const usable=p=>p?.circle&&!p.held&&Number.isFinite(p.x+p.y);
const dead=(v,d)=>Math.sign(v)*Math.max(0,Math.abs(v)-d);
export function createJoystick(){return {owner:null,candidate:null,start:null,anchor:null,scale:.4,lastStamp:-Infinity,received:-Infinity,yaw:0,pitch:0,dx:0,dy:0};}
export function resetJoystick(s){Object.assign(s,createJoystick());}
export function updateJoystick(s,pair,stamp,now=stamp,gain=1){
 if(!Number.isFinite(stamp)||stamp<=s.lastStamp)return false;
 if(now-stamp>350){resetJoystick(s);return false;}
 if(s.owner!==null){
  const p=pair?.[s.owner];
  if(!usable(p)||now-s.received>360){resetJoystick(s);return false;}
  s.lastStamp=stamp;s.received=now;
  s.dx=(p.x-s.anchor.x)/s.scale;s.dy=(p.y-s.anchor.y)/s.scale;
  const g=clamp(gain,.35,2.2);
  // Camera-view image x is reversed relative to the player's real left/right.
  s.yaw=clamp(dead(s.dx,.065)/.38,-1,1)*3.5*g;
  s.pitch=-clamp(dead(s.dy,.10)/.50,-1,1)*1.50*g;
  return true;
 }
 const ids=[0,1].filter(i=>usable(pair?.[i]));
 s.lastStamp=stamp;s.received=now;
 if(ids.length!==1){s.candidate=null;s.start=null;return false;}
 const i=ids[0],p=pair[i];
 if(s.candidate!==i||!s.start||stamp-s.start.t>300){s.candidate=i;s.start={t:stamp,x:p.x,y:p.y};return false;}
 if(stamp-s.start.t<15)return false;
 s.owner=i;s.anchor={x:p.x,y:p.y};s.scale=clamp(p.scale||.4,.12,.85);s.candidate=null;s.start=null;
 return true;
}
export function consumeJoystick(s,now,dt){
 if(s.owner===null)return {yaw:0,pitch:0};
 if(now-s.received>260){resetJoystick(s);return {yaw:0,pitch:0};}
 const d=clamp(dt,0,.055);return {yaw:s.yaw*d,pitch:s.pitch*d};
}
