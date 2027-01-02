// Original, engine-independent movement helpers (metres).
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const lerp=(a,b,t)=>a+(b-a)*t;
export function collides(x,z,r,obstacles){
 if(x-r< -17.3||x+r>17.3||z-r< -25.3||z+r>23.3)return true;
 for(const b of obstacles){const qx=clamp(x,b.x-b.w/2,b.x+b.w/2),qz=clamp(z,b.z-b.d/2,b.z+b.d/2);if((x-qx)**2+(z-qz)**2<r*r)return true;}
 return false;
}
export function move(pos,dx,dz,r,obstacles){
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.19));
 for(let i=0;i<n;i++){let x=pos.x+dx/n,z=pos.z+dz/n;if(!collides(x,pos.z,r,obstacles))pos.x=x;if(!collides(pos.x,z,r,obstacles))pos.z=z;}
 return pos;
}
export function movement(yaw,side,forward){
 const mag=Math.max(1,Math.hypot(side,forward));return {x:(side*Math.cos(yaw)-forward*Math.sin(yaw))/mag,z:(-side*Math.sin(yaw)-forward*Math.cos(yaw))/mag};
}
export function yawTo(current,target,t){let d=((target-current+Math.PI*3)%(Math.PI*2))-Math.PI;return current+d*t;}
export function nearestInteract(pos,spots,max=3.4){let best=null,dist=max;for(const s of spots){let d=Math.hypot(pos.x-s.x,pos.z-s.z);if(d<dist){best=s;dist=d;}}return best;}
export function cameraSafeDistance(target,dir,distance,obstacles){for(let d=distance;d>.4;d-=.15){let p={x:target.x+dir.x*d,z:target.z+dir.z*d};if(!collides(p.x,p.z,.16,obstacles))return d;}return .4;}
