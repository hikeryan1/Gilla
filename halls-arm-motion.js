// Pure visual layer; does not modify propulsion targets, contacts or physics.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const v=(x=0,y=0,z=0)=>({x,y,z});
export function hallArmMotion({side,target,phase='idle',progress=0,anchor=null,clock=0,velocity=v(),action=false,preview=false,aim=0}){
 const sign=side==='left'?-1:1,t=clamp(progress,0,1),arc=Math.sin(Math.PI*t);
 let point={...target},curl=.23,spread=.85,normal=null,normalWeight=0,roll=sign*.13;
 const relaxed=clamp(1-aim*2,0,1);
 if(anchor){return {target:point,curl:anchor.type==='floor'?0:.82,spread:anchor.type==='floor'?1.25:.62,normal:null,normalWeight:0};}
 if(!preview&&action){
  if(phase==='down'){point.x+=sign*.065*arc;point.y+=.065*arc;point.z-=.11*arc;curl=.22*(1-t);spread=1+.25*t;normal=v(0,1,0);normalWeight=t*t;}
  else if(phase==='recover'||phase==='plant'){point.x+=sign*.105*arc;point.y+=.13*arc;point.z-=.045*arc;point.z+=.11*relaxed*t;point.y+=.065*relaxed*t;curl=.12+.24*arc;spread=.9;}
  else if(phase==='reach'){point.x+=sign*.08*arc;point.y+=.10*arc;point.z+=.04*arc;curl=.18+.36*t;spread=.85;}
 }else if(!preview){
  const speed=clamp(Math.hypot(velocity.x,velocity.z)/8,0,1),breathe=Math.sin(clock*2.0+sign*.45);
  point.x+=sign*.009*Math.sin(clock*1.7);point.y+=.014*breathe+.028*speed+.065*relaxed;point.z+=.012*Math.cos(clock*1.45+sign*.35)+.065*speed+.11*relaxed;
 }
 return {target:point,curl,spread,normal,normalWeight,roll};
}
// Fuller shoulders and upper arms, narrower elbows, rounded forearms and a
// tapered wrist, with a smooth bend rather than two rigid cylinders.
export function detailedArmSamples(a,b,c){
 const mix=(p,q,t)=>v(p.x+(q.x-p.x)*t,p.y+(q.y-p.y)*t,p.z+(q.z-p.z)*t);
 const start=mix(a,b,.88),end=mix(b,c,.12),points=[],radii=[],flatten=[];
 for(let i=0;i<=8;i++){const t=i/8;points.push(mix(a,start,t));radii.push(.153+.038*Math.sin(Math.PI*t)-.047*t);flatten.push(.94+.11*Math.sin(Math.PI*t));}
 for(let i=1;i<=6;i++){const t=i/6;points.push(mix(mix(start,b,t),mix(b,end,t),t));radii.push(.106+.012*Math.sin(Math.PI*t)+.008*t);flatten.push(.98);}
 for(let i=1;i<=10;i++){const t=i/10;points.push(mix(end,c,t));radii.push(.114+.054*Math.sin(Math.PI*Math.pow(t,.72))-.046*t);flatten.push(.93-.08*t);}
 return {points,radii,flatten};
}
