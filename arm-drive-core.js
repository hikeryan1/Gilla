// Independent short virtual palm pushes. No need to strike a real surface.
// A low open palm is virtually planted; displacement earns finite movement.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const valid=p=>p&&!p.held&&!p.circle&&!p.closed&&Number.isFinite(p.x+p.y+p.z);
const slot=()=>({last:null,t:-Infinity,seen:-Infinity,x:0,z:0,active:false,planted:false});
export function createArmDrive(){return {hands:[slot(),slot()],lastStamp:-Infinity,count:0,ready:false};}
export function resetArmDrive(s){const count=s.count;Object.assign(s,createArmDrive());s.count=count;}
export function updateArmDrive(s,pair,stamp,now=stamp){
 if(!Number.isFinite(stamp)||stamp<=s.lastStamp)return;
 if(now-stamp>350){resetArmDrive(s);return;}
 s.lastStamp=stamp;
 for(let i=0;i<2;i++){
  const p=pair?.[i],h=s.hands[i];
  if(!valid(p)){s.hands[i]=slot();continue;}
  s.ready=true;
  const last=h.last,dt=(stamp-h.t)/1000;
  h.last={...p};h.t=stamp;h.seen=now;
  h.planted=p.y>.33;
  if(!last||dt<.008||dt>.30||p.space!==last.space){h.x=h.z=0;h.active=false;continue;}
  const dx=p.x-last.x,dy=p.y-last.y,dz=p.z-last.z;
  if(Math.hypot(dx,dy)>.70||Math.abs(dz)>.80){h.x=h.z=0;h.active=false;continue;}
  // Bringing a hand upward to reset never propels the player backwards.
  if(!h.planted||dy<-.040){h.active=false;continue;}
  const down=Math.max(0,dy-.009),back=Math.max(0,dz-.023);
  const side=Math.abs(dx)>.020&&last.y>.32?-(dx-Math.sign(dx)*.020)*2.10:0;
  // Downward motion simulates pushing the virtual floor behind the player.
  // Opposite horizontal displacement simulates palm traction.
  const forward=down*4.0+back*2.05;
  if(forward<.018&&Math.abs(side)<.025){h.active=false;continue;}
  if(!h.active)s.count++;
  h.active=true;h.x=clamp(h.x+side,-.80,.80);h.z=clamp(h.z-forward,-1.15,.65);
 }
}
export function consumeArmDrive(s,now,dt,gain=1){
 let x=0,z=0;const contributions=[];
 const d=clamp(dt,0,.06),g=clamp(gain,.5,3),cap=5.4*d;
 for(const h of s.hands){
  if(now-h.seen>300){h.x=h.z=0;h.active=false;continue;}
  const f=1-Math.exp(-d*13);
  const dx=h.x*f,dz=h.z*f;contributions.push({h,dx,dz});x+=dx;z+=dz;
 }
 const length=Math.hypot(x*g,z*g),scale=length>cap&&length>0?cap/length:1;
 // Do not discard movement simply because the speed cap was reached.
 for(const {h,dx,dz} of contributions){h.x-=dx*scale;h.z-=dz*scale;}
 return {x:x*g*scale,z:z*g*scale};
}
export function armDriveLabel(s,now){
 const live=s.hands.filter(h=>now-h.seen<280);
 if(!live.length)return 'Show open hands';
 if(live.some(h=>h.active||Math.hypot(h.x,h.z)>.025))return 'Pushing · '+s.count;
 return 'Ready · '+s.count;
}

// A relaxed, partially folded hand is not an intentional palm push.
// Metric landmarks avoid confusing fingers pointing into the camera with a fist.
export function drivePalmOpen(image,world,aspect=4/3){
 const open=(pts,metric)=>{
  if(pts?.length!==21||!pts.every(p=>Number.isFinite(p.x+p.y+(p.z??0))))return null;
  const d=(a,b)=>Math.hypot((a.x-b.x)*(metric?1:aspect),a.y-b.y,metric?a.z-b.z:0);
  const palm=d(pts[0],pts[9]);if(palm<(metric?.009:.003))return null;
  let n=0;
  for(const [base,mid,tip] of [[5,6,8],[9,10,12],[13,14,16],[17,18,20]]){
   const chain=d(pts[base],pts[mid])+d(pts[mid],pts[tip]);
   if(chain>0&&d(pts[base],pts[tip])/chain>.78&&d(pts[base],pts[tip])>palm*.47)n++;
  }
  return n>=3;
 };
 return open(world,true)??open(image,false)??false;
}
