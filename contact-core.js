// Continuous collision for tracked hands and virtual held props. AABBs are
// conservative contact proxies; the room's actual dynamics remain in Cannon.
const axes=['x','y','z'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const vec=(x=0,y=0,z=0)=>({x,y,z});
const add=(a,b,k=1)=>vec(a.x+b.x*k,a.y+b.y*k,a.z+b.z*k);
const sub=(a,b)=>add(a,b,-1);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const length=a=>Math.hypot(a.x,a.y,a.z);
const unit=a=>length(a)>1e-8?add(vec(),a,1/length(a)):vec();
const EPS=.0008;
const padding=p=>typeof p==='number'?vec(p,p,p):p;
export function boxBounds(center,half,ref=null){return {min:sub(center,half),max:add(center,half),ref};}
export function distanceToBox(point,box){
 return Math.hypot(...axes.map(a=>Math.max(box.min[a]-point[a],point[a]-box.max[a],0)));
}
function expanded(b,p){return {min:sub(b.min,p),max:add(b.max,p),ref:b.ref};}
function penetration(p,b){
 if(!axes.every(a=>p[a]>b.min[a]+EPS&&p[a]<b.max[a]-EPS))return null;
 let best=null;
 for(const a of axes)for(const sign of [-1,1]){
  const depth=sign<0?p[a]-b.min[a]:b.max[a]-p[a];
  if(!best||depth<best.depth){const normal=vec();normal[a]=sign;best={depth,normal,box:b};}
 }
 return best;
}
function sweep(start,delta,b){
 let enter=-Infinity,exit=Infinity,normal=vec();
 for(const a of axes){
  if(Math.abs(delta[a])<1e-9){if(start[a]<b.min[a]||start[a]>b.max[a])return null;continue;}
  const low=(b.min[a]-start[a])/delta[a],high=(b.max[a]-start[a])/delta[a];
  const near=Math.min(low,high),far=Math.max(low,high);
  if(near>enter){enter=near;normal=vec();normal[a]=delta[a]>0?-1:1;}
  exit=Math.min(exit,far);if(enter>exit)return null;
 }
 if(enter<-.0001||enter>1||exit<0||dot(delta,normal)>=0)return null;
 return {t:Math.max(0,enter),normal,box:b};
}
// Resolve earliest contact then slide along the impact plane. Handles rapid
// pose changes without letting wrists teleport through walls.
export function moveContact(start,target,radius,boxes){
 if(!start||!target||!Number.isFinite(start.x+start.y+start.z+target.x+target.y+target.z))return {point:target,contacts:[]};
 const p=padding(radius),bounds=[];
 const min=vec(),max=vec();
 for(const a of axes){min[a]=Math.min(start[a],target[a])-p[a]-.18;max[a]=Math.max(start[a],target[a])+p[a]+.18;}
 for(const b of boxes)if(b.min.x<=max.x&&b.max.x>=min.x&&b.min.y<=max.y&&b.max.y>=min.y&&b.min.z<=max.z&&b.max.z>=min.z)bounds.push(expanded(b,p));
 if(!bounds.length)return {point:{...target},contacts:[]};
 let at={...start},contacts=[];
 for(let i=0;i<5;i++){let hit=null;for(const b of bounds){const p=penetration(at,b);if(p&&(!hit||p.depth<hit.depth))hit=p;}if(!hit)break;at=add(at,hit.normal,hit.depth+EPS);contacts.push({...hit,point:{...at},into:0});}
 let remaining=sub(target,at);
 for(let i=0;i<4&&length(remaining)>.00005;i++){
  let closest=null;
  for(const b of bounds){const hit=sweep(at,remaining,b);if(hit&&(!closest||hit.t<closest.t))closest=hit;}
  if(!closest){at=add(at,remaining);break;}
  at=add(add(at,remaining,closest.t),closest.normal,EPS);
  const into=Math.max(0,-dot(remaining,closest.normal));
  contacts.push({...closest,point:{...at},into});
  remaining=add(remaining,remaining,-closest.t);
  const inward=dot(remaining,closest.normal);if(inward<0)remaining=add(remaining,closest.normal,-inward);
 }
 return {point:at,contacts};
}
export function pushImpulse(contact,dt,mass){
 if(!contact||contact.into<=.001||mass<=0)return vec();
 const speed=clamp(contact.into/Math.max(dt,.014),0,3.5);
 return add(vec(),contact.normal,-Math.min(2.8,mass*(speed*.55)));
}
// World AABB half extents for a rotated box; supports held-object collision.
export function rotatedHalf(half,q){
 const {x,y,z,w}=q;
 const m=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]];
 const h=[half.x,half.y,half.z];return vec(...m.map(row=>row.reduce((s,n,i)=>s+Math.abs(n)*h[i],0)));
}
// A button toggles only on new contact; a held fingertip cannot repeat.
export function updatePress(s,distance,now,enabled=true){
 if(!enabled||distance>.145){s.down=false;return false;}
 if(!s.down&&distance<.075&&now-(s.last??-Infinity)>280){s.down=true;s.last=now;return true;}
 return false;
}
