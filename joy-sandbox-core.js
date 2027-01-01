// Lightweight, original yellow-room object sandbox. All positions, contacts
// and throws are virtual; camera frames never leave the local device.
const SIDES=['left','right'];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const v=(x=0,y=0,z=0)=>({x,y,z});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const down=b=>!!b?.pressed||b?.value>=.65;
export function objectButtons(devices=[],assignments={}){
 const paired=devices.find(d=>/joy-con\s*\(l\/r\).*extended gamepad/i.test(d.id)&&d.buttons.length>=14);
 const result={left:false,right:false,available:{left:false,right:false}};
 for(const [side,index,label] of [['left',13,'l'],['right',3,'r']]){
  const saved=assignments?.[side],matches=saved?devices.filter(d=>d.id===saved.id&&d.buttons[saved.button]):[];
  const explicit=saved&&(devices.find(d=>d.key===saved.key&&d.id===saved.id&&d.buttons[saved.button])??(matches.length===1?matches[0]:null));
  if(explicit){result.available[side]=true;result[side]=down(explicit.buttons[saved.button]);continue;}
  const d=paired??devices.find(d=>d.mapping==='standard'&&new RegExp('joy-con\\s*\\('+label+'\\)','i').test(d.id)&&d.buttons.length>index);
  if(d?.buttons[index]){result.available[side]=true;result[side]=down(d.buttons[index]);}
 }
 return result;
}
export const PROPS=[
 ['amber-cube','box','#bd772d',.22,-.65,2.55],
 ['blue-ball','ball','#567d9e',.21,.65,2.48],
 ['green-cylinder','cylinder','#548564',.22,-1.8,1.6],
 ['red-block','box','#aa5e47',.24,1.75,1.45],
 ['cream-ball','ball','#e0cba1',.19,-2.5,-1.5],
 ['purple-cylinder','cylinder','#8880a6',.20,2.35,-1.7],
 ['teal-ball','ball','#559c9c',.23,.25,-3.0],
 ['brown-box','box','#966c44',.25,-3.85,3.1],
 ['gray-cylinder','cylinder','#87928d',.19,3.8,3.15],
 ['orange-cube','box','#cb9552',.23,-.7,-5.3]
];
export function createSandbox(){
 return {objects:PROPS.map(([id,shape,color,r,x,z])=>({id,shape,color,r,pos:v(x,r,z),velocity:v(),spin:0,holder:null})),held:{left:null,right:null},targets:{left:null,right:null},previous:{left:false,right:false}};
}
export function resetSandbox(s){Object.assign(s,createSandbox());}
export function releaseObject(s,k){
 const o=s.objects.find(x=>x.id===s.held[k]);if(o)o.holder=null;s.held[k]=null;
}
function choose(s,k,hand,player,yaw,environment){
 if(!hand)return null;
 const sign=k==='left'?-1:1,c=Math.cos(yaw),n=Math.sin(yaw),sh={x:player.x+c*sign*.31+n*.06,y:player.y+1.13,z:player.z-n*sign*.31+c*.06};
 let winner=null,score=Infinity;
 for(const o of s.objects){
  if(o.holder||dist(o.pos,sh)>1.75+o.r||environment?.line&&!environment.line(player,o.pos,.06))continue;
  const h=dist(o.pos,hand),dx=o.pos.x-player.x,dz=o.pos.z-player.z,forward=-dx*n-dz*c,side=dx*c-dz*n;
  // A generous hand radius plus a short front-facing grab assist.
  // Objects behind the player or beyond reachable distance are excluded.
  if(forward<-.22||h>.85+o.r&&(Math.hypot(dx,dz)>1.65+o.r||sign*side<-.45))continue;
  const cost=h+(sign*side<-.15?.35:0);if(cost<score){winner=o;score=cost;}
 }
 return winner;
}
function wallMove(o,start,bounds,environment,held=false){
 if(environment){const p=(held&&environment.resolveHeld?environment.resolveHeld:environment.resolve)(start,o.pos,o.r);if(Math.abs(p.x-o.pos.x)>.0001)o.velocity.x*=-.32;if(Math.abs(p.z-o.pos.z)>.0001)o.velocity.z*=-.32;o.pos.x=p.x;o.pos.z=p.z;}collideRoom(o,bounds);
}
function collideRoom(o,bounds){
 const p=o.pos,q=o.velocity,r=o.r;
 const lowX=bounds.minX+r,highX=bounds.maxX-r,lowZ=bounds.minZ+r,highZ=bounds.maxZ-r;
 if(p.x<lowX||p.x>highX){p.x=clamp(p.x,lowX,highX);q.x*=-.32;}
 if(p.z<lowZ||p.z>highZ){p.z=clamp(p.z,lowZ,highZ);q.z*=-.32;}
 if(p.y<r){p.y=r;q.y=q.y<-.55?-q.y*.27:0;q.x*=.87;q.z*=.87;}
 const height=bounds.ceiling??4.60;if(p.y>height-r){p.y=height-r;q.y=Math.min(0,q.y);}
}
export function stepSandbox(s,{dt=0,bounds,player,yaw=0,hands={},buttons={},anchors={},enabled=true,environment=null}){
 const now=Object.fromEntries(SIDES.map(k=>[k,!!(buttons[k]&&buttons.available?.[k])]));
 const dtSafe=clamp(dt,0,.10);
 if(!enabled){s.previous=now;s.targets={left:null,right:null};return;}
 for(const k of SIDES){
  if(s.held[k]&&(anchors[k]||!now[k]))releaseObject(s,k);
  // Hold the face button to grip; release it to drop. A held input may
  // acquire an object that enters reach later, but never through a wall grip.
  const candidate=!s.held[k]&&!anchors[k]?choose(s,k,hands[k],player,yaw,environment):null;
  s.targets[k]=candidate?.id??null;
  if(now[k]&&candidate){candidate.holder=k;s.held[k]=candidate.id;candidate.velocity=v();s.targets[k]=null;}
 }
 s.previous=now;
 for(const o of s.objects){
  if(o.holder){
   const h=hands[o.holder];if(h){
    const next={x:h.x-Math.sin(yaw)*.13,y:h.y+.015,z:h.z-Math.cos(yaw)*.13};
    const q=dtSafe>.001?v((next.x-o.pos.x)/dtSafe,(next.y-o.pos.y)/dtSafe,(next.z-o.pos.z)/dtSafe):v();
    const speed=Math.hypot(q.x,q.y,q.z),scale=Math.min(1,3.8/Math.max(.01,speed));
    o.velocity={x:q.x*scale,y:q.y*scale,z:q.z*scale};const start=o.pos;o.pos=next;wallMove(o,start,bounds,environment,true);
   }continue;
  }
  const n=Math.max(1,Math.ceil(dtSafe/.016)),step=dtSafe/n;
  for(let i=0;i<n;i++){const start={...o.pos};o.velocity.y-=9.8*step;o.pos.x+=o.velocity.x*step;o.pos.y+=o.velocity.y*step;o.pos.z+=o.velocity.z*step;wallMove(o,start,bounds,environment);const drag=Math.exp(-(o.pos.y<=o.r+.005?4:.25)*step);o.velocity.x*=drag;o.velocity.z*=drag;}
  o.spin+=Math.hypot(o.velocity.x,o.velocity.z)*dtSafe/Math.max(.06,o.r);
 }
 // Modest bounded object/object separation, excluding occupied hands.
 for(let i=0;i<s.objects.length;i++)for(let j=i+1;j<s.objects.length;j++){
  const a=s.objects[i],b=s.objects[j];if(a.holder||b.holder)continue;const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d=Math.hypot(dx,dz),over=a.r+b.r-d;
  if(over<=0||Math.abs(a.pos.y-b.pos.y)>a.r+b.r)continue;
  const nx=d>.001?dx/d:1,nz=d>.001?dz/d:0; const oldA={...a.pos},oldB={...b.pos};a.pos.x-=nx*over*.5;a.pos.z-=nz*over*.5;b.pos.x+=nx*over*.5;b.pos.z+=nz*over*.5;wallMove(a,oldA,bounds,environment);wallMove(b,oldB,bounds,environment);
 }
}
