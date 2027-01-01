// Two original, room-scale yellow halls. Wide circulation is intentional:
// each floor is organised around three long cross-halls instead of a cell maze.
export const SIZE=116,HALF=58,HEIGHT=5.5,RISE=5.88,CELL=116/24,SIDE=24,RADIUS=.30;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const copy=p=>({x:p.x,y:p.y??0,z:p.z});
function rng(seed){let n=seed>>>0;return()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);}
const BOXES=[
 [-53,-31],[-23,-8],[1,21],[29,53]
];
const HALLS=[
 [-53,-30],[-22,-4],[5,23],[31,53]
];
export const STAIRS=[
 {id:'west',x:-15.5,z0:-19,z1:-7.1,w:4.6},
 {id:'east',x:41,z0:49,z1:34,w:4.6}
].map(s=>({...s,minX:s.x-s.w/2,maxX:s.x+s.w/2,minZ:Math.min(s.z0,s.z1),maxZ:Math.max(s.z0,s.z1)}));
const bounds={minX:-HALF,maxX:HALF,minZ:-HALF,maxZ:HALF,ceiling:HEIGHT,maxClimb:HEIGHT-1.74};
const contains=(s,p,r=0)=>p.x>s.minX-r&&p.x<s.maxX+r&&p.z>s.minZ-r&&p.z<s.maxZ+r;
const progress=(s,p)=>(p.z-s.z0)/(s.z1-s.z0);
const makeRect=(x,z,w,d,kind='wall')=>({x,z,w,d,kind,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
export function createWideFloor(level,seed=19254){
 const random=rng(seed+level*9157),walls=[],lintels=[],furniture=[],rooms=[],buckets=Array.from({length:SIDE*SIDE},()=>[]);
 const center=id=>({x:-HALF+(id%SIDE+.5)*CELL,y:0,z:-HALF+(Math.floor(id/SIDE)+.5)*CELL});
 const cellOf=p=>clamp(Math.floor((p.z+HALF)/CELL),0,SIDE-1)*SIDE+clamp(Math.floor((p.x+HALF)/CELL),0,SIDE-1);
 function register(b){const lo=cellOf({x:b.minX-2,z:b.minZ-2}),hi=cellOf({x:b.maxX+2,z:b.maxZ+2});for(let j=Math.floor(lo/SIDE);j<=Math.floor(hi/SIDE);j++)for(let i=lo%SIDE;i<=hi%SIDE;i++)buckets[j*SIDE+i].push(b);}
 function wall(x,z,w,d,kind='wall'){const b=makeRect(x,z,w,d,kind);walls.push(b);register(b);}
 const thickness=.24;
 // Enclosed exterior, uninterrupted central circulation and broad room openings.
 wall(-HALF,0,thickness,SIZE+thickness);wall(HALF,0,thickness,SIZE+thickness);wall(0,-HALF,SIZE+thickness,thickness);wall(0,HALF,SIZE+thickness,thickness);
 function portal(axis,value,lo,hi,{width=5.4,offset=0,open=false}={}){
  if(open)return;
  const mid=clamp((lo+hi)/2+offset,lo+width/2+.25,hi-width/2-.25),a=mid-width/2,b=mid+width/2;
  const add=(u,v)=>{if(v-u>.06){const c=(u+v)/2,d=v-u+.10;if(axis==='x')wall(value,c,thickness,d);else wall(c,value,d,thickness);}};
  add(lo,a);add(b,hi);
  if(axis==='x')lintels.push({x:value,z:mid,w:thickness,d:width+.10,y:(HEIGHT+3.60)/2,h:HEIGHT-3.60});
  else lintels.push({x:mid,z:value,w:width+.10,d:thickness,y:(HEIGHT+3.60)/2,h:HEIGHT-3.60});
 }
 const occupied=new Set();
 // Merge some lots into larger galleries with distinctive silhouettes.
 const specials=level===0?[
  {i:0,j:2,w:2,d:1,type:'lounge',name:'Arrival lounge'},
  {i:2,j:0,w:2,d:1,type:'gallery',name:'Conference gallery'}
 ]:[
  {i:0,j:0,w:2,d:1,type:'gallery',name:'Upper gallery'},
  {i:2,j:2,w:2,d:1,type:'lounge',name:'Upper lounge'}
 ];
 const stairLots=new Set(['1,1','3,3']);
 function addRoom(i,j,w,d,type,name){
  for(let z=j;z<j+d;z++)for(let x=i;x<i+w;x++)occupied.add(x+','+z);
  const x0=BOXES[i][0],x1=BOXES[i+w-1][1],z0=HALLS[j][0],z1=HALLS[j+d-1][1];
  const r={id:rooms.length,i,j,x0,x1,z0,z1,x:(x0+x1)/2,z:(z0+z1)/2,w:x1-x0,d:z1-z0,type,name};rooms.push(r);
  if(type==='stair'){
   // Both ends of the stair room open into the through corridors.
   portal('z',z0,x0,x1,{width:6.6});portal('z',z1,x0,x1,{width:6.6});
   portal('x',x0,z0,z1,{width:5.4});portal('x',x1,z0,z1,{width:5.4});
  }else{
   const large=w>1||d>1,wide=large?8.6:5.8;
   portal('x',x0,z0,z1,{width:large?6.8:5.2,offset:random()*1.4-.7,open:large&&random()<.42});
   portal('x',x1,z0,z1,{width:large?6.8:5.2,offset:random()*1.4-.7});
   portal('z',z0,x0,x1,{width:wide,offset:large?-3:random()*2-1,open:large&&random()<.35});
   portal('z',z1,x0,x1,{width:wide,offset:large?3:random()*2-1});
   if(large){ // a small number of pillars, separated by generous open space
    for(let k=0;k<(r.w>34?3:2);k++){const x=x0+7+(r.w-14)*k/Math.max(1,(r.w>34?2:1));wall(x,z0+4,.58,.58,'column');}
   }
  }
  return r;
 }
 for(const a of specials)addRoom(a.i,a.j,a.w,a.d,a.type,a.name);
 const types=['meeting','storage','office','empty','lounge','office','storage','meeting'];
 for(let j=0;j<4;j++)for(let i=0;i<4;i++){const k=i+','+j;if(occupied.has(k))continue;const type=stairLots.has(k)?'stair':types[(i+3*j+level*3)%types.length];addRoom(i,j,1,1,type,type==='stair'?'Stair hall':type[0].toUpperCase()+type.slice(1));}
 // Furniture groups live toward the sides of each room and never occupy
 // the central sightline, door axes, stair hall or main through corridors.
 function addFurniture(kind,x,z,angle=0,l=1,color=0){
  const specs={chair:[.61,.64],desk:[1.65,.81],table:[2.2,1.05],sofa:[2.20,.90],cabinet:[.78,.52],shelf:[1.56,.49],bench:[1.58,.58],cart:[.83,.58],boxes:[.8,.77],plant:[.61,.61],counter:[2.4,.78]};
  const [w,d]=specs[kind],sw=(Math.abs(Math.cos(angle))*w+Math.abs(Math.sin(angle))*d)*l,sd=(Math.abs(Math.sin(angle))*w+Math.abs(Math.cos(angle))*d)*l;
  const item={...makeRect(x,z,sw,sd,'furniture'),id:level+'-'+furniture.length,shape:kind,angle,scale:l,color,baseW:w,baseD:d};
  // Furniture footprints do not overlap walls or earlier furniture.
  const radius=Math.max(sw,sd)*.51;
  for(const b of buckets[cellOf(item)])if(Math.abs(x-b.x)<sw/2+b.w/2+.10&&Math.abs(z-b.z)<sd/2+b.d/2+.10)return;
  for(const s of STAIRS)if(contains(s,item,radius+1))return;
  furniture.push(item);register(item);
 }
 function row(r,side,type,count,offset=0){const z=side===0?r.z0+2.5:r.z1-2.5,angle=side===0?0:Math.PI;for(let n=0;n<count;n++){const x=r.x0+2.5+n*2.5+offset;if(x>r.x1-2.4||Math.abs(x-r.x)<3.5)continue;addFurniture(type,x,z,angle,1,(n+level)%3);}}
 for(const r of rooms){
  if(r.type==='stair'||r.type==='empty')continue;
  if(r.type==='lounge'||r.type==='gallery'){
   for(let s of [-1,1]){
    const x=r.x+s*(r.w*.30),z=r.z+2.7;
    addFurniture('sofa',x,z+2.1,Math.PI,1,s<0?1:0);addFurniture('table',x,z,0,.75,1);
    addFurniture('chair',x-1.3,z-1.1,Math.PI/2,1,2);addFurniture('chair',x+1.3,z-1.1,-Math.PI/2,1,1);
    addFurniture('plant',x+2.2,z+2,0);addFurniture('cabinet',x-2.1,z+2.2,0);
    addFurniture('bench',x,r.z0+2.2,0);
   }
   row(r,0,'counter',Math.floor(r.w/3.2),.4);
  }else if(r.type==='office'||r.type==='meeting'){
   // Separate little desk islands leave a continuous wide route in the middle.
   for(const side of [-1,1])for(const end of [-1,1]){const x=r.x+side*(r.w*.29),z=r.z+end*(r.d*.29);
    addFurniture(r.type==='office'?'desk':'table',x,z,0,1,0);
    addFurniture('chair',x,z+1.17,Math.PI,1,side===1?1:0);
    if(r.type==='meeting')addFurniture('chair',x,z-1.17,0,1,2);
    addFurniture('cabinet',x+side*1.5,z,Math.PI/2,1,2);
   }
  }else{
   row(r,0,'shelf',Math.floor(r.w/2.4));row(r,1,'shelf',Math.floor(r.w/2.4));
   for(const side of [-1,1]){const x=r.x+side*r.w*.29;addFurniture('boxes',x,r.z-2.3,0,1,1);addFurniture('cart',x,r.z+2.3,Math.PI/2,1,0);}
  }
 }
 const fixtures=Array.from({length:SIDE*SIDE},(_,i)=>({...center(i),dim:random()<.022,axis:random()<.68?'z':'x'}));
 function solidClear(p,r=RADIUS){
  if(p.x<-HALF+r||p.x>HALF-r||p.z<-HALF+r||p.z>HALF-r)return false;
  for(const b of buckets[cellOf(p)]){const dx=p.x-clamp(p.x,b.minX,b.maxX),dz=p.z-clamp(p.z,b.minZ,b.maxZ);if(dx*dx+dz*dz<(r+.0005)**2)return false;}return true;
 }
 function clear(p,r=RADIUS){return solidClear(p,r)&&!STAIRS.some(s=>contains(s,p,r));}
 // Hunter-only airborne clearance. Furniture has conservative visual height
 // bounds; walls, pillars, stair openings and doorway lintels stay solid.
 const furnitureTop={chair:1.05,desk:1.35,table:.95,sofa:1.12,cabinet:1.80,shelf:2.25,bench:.75,cart:.95,boxes:.9,plant:1.38,counter:1.25};
 function airClear(p,r=RADIUS,y=0,actorHeight=2.25){
  if(p.x<-HALF+r||p.x>HALF-r||p.z<-HALF+r||p.z>HALF-r||y<0||y+actorHeight>HEIGHT-.05||STAIRS.some(s=>contains(s,p,r)))return false;
  const touches=b=>{const dx=p.x-clamp(p.x,b.minX,b.maxX),dz=p.z-clamp(p.z,b.minZ,b.maxZ);return dx*dx+dz*dz<(r+.0005)**2;};
  for(const b of buckets[cellOf(p)])if(touches(b)&&(b.kind!=='furniture'||y<(furnitureTop[b.shape]??2.25)*(b.scale??1)+.10))return false;
  for(const b of lintels)if(y+actorHeight>b.y-b.h/2-.045&&touches({minX:b.x-b.w/2,maxX:b.x+b.w/2,minZ:b.z-b.d/2,maxZ:b.z+b.d/2}))return false;
  return true;
 }
 function line(a,b,r=.025,allowShaft=false){const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.09));for(let i=0;i<=n;i++){let t=i/n;if(!(allowShaft?solidClear:clear)({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},r))return false;}return true;}
 // Eye-to-eye ray. Use the existing height-aware clearance so a low
 // bench does not make a standing player invisible, but walls do.
 function sight(a,b,allowShaft=false){
  if(allowShaft)return line(a,b,.025,true);
  const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.18));
  for(let i=0;i<=n;i++){const t=i/n,p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};const y=clamp(a.y+(b.y-a.y)*t,.05,HEIGHT-.12);if(!airClear(p,.025,y,.035))return false;}
  return true;
 }
 function clipHand(a,b,allowShaft=false){const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.05)),p={...a,y:clamp(b.y,.045,HEIGHT-.07)};for(let i=1;i<=n;i++){let t=i/n,q={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};if(!(allowShaft?solidClear:clear)(q,.075))break;p.x=q.x;p.z=q.z;}return p;}
 function resolve(old,wanted,r=RADIUS,allowShaft=false){const pass=allowShaft?solidClear:clear;let p=copy(old),dx=wanted.x-old.x,dz=wanted.z-old.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.08));for(let i=0;i<n;i++){if(pass({x:p.x+dx/n,z:p.z},r))p.x+=dx/n;if(pass({x:p.x,z:p.z+dz/n},r))p.z+=dz/n;}p.y=wanted.y??p.y;return p;}
 function grip(pos,side,yaw,reach=1.445){
  if(pos.y>=bounds.maxClimb-.006)return null;
  const sign=side==='left'?-1:1,c=Math.cos(yaw),s=Math.sin(yaw),f={x:-s,z:-c},sh={x:pos.x+c*sign*.31+s*.06,y:pos.y+1.13,z:pos.z-s*sign*.31+c*.06};let best=null,score=Infinity;
  for(const b of buckets[cellOf(pos)]){if(b.kind==='furniture')continue;
   for(const [axis,value,n,other,lo,hi] of [['x',b.minX-.06,{x:-1,y:0,z:0},'z',b.minZ,b.maxZ],['x',b.maxX+.06,{x:1,y:0,z:0},'z',b.minZ,b.maxZ],['z',b.minZ-.06,{x:0,y:0,z:-1},'x',b.minX,b.maxX],['z',b.maxZ+.06,{x:0,y:0,z:1},'x',b.minX,b.maxX]]){
    const facing=-(f.x*n.x+f.z*n.z),gap=(sh[axis]-value)*n[axis];if(facing<.28||gap<0||gap>1.20)continue;
    const p={x:sh.x+f.x*.16,y:Math.min(HEIGHT-.19,sh.y+.60),z:sh.z+f.z*.16};p[axis]=value;p[other]=clamp(p[other],lo+.06,hi-.06);
    const localX=(p.x-pos.x)*c-(p.z-pos.z)*s;if(sign*localX<.095||Math.hypot(p.x-sh.x,p.y-sh.y,p.z-sh.z)>reach-.035||!line(pos,p,.025))continue;
    const cost=gap+(1-facing)*.36;if(cost<score){best={point:p,normal:n,type:'wall',climb:true};score=cost;}
   }
  }return best;
 }
 return {level,bounds:{...bounds},side:SIDE,cell:CELL,count:SIDE*SIDE,height:HEIGHT,center,cellOf,walls,lintels,fixtures,rooms,furniture,solidClear,clear,airClear,resolve,clipHand,line,sight,grip,holes:STAIRS};
}
export function createWideHalls(){
 const floors=[createWideFloor(0),createWideFloor(1)],nav={level:0,stair:null,base:0},spawn={x:-30.5,y:0,z:19.5},spawnYaw=0;
 function reset(){nav.level=0;nav.stair=null;nav.base=0;}
 function attempt(p,q,r){
  if(nav.stair){
   const s=nav.stair,t=progress(s,q);
   if(q.x<s.minX+r||q.x>s.maxX-r)return false;
   if(t<=0||t>=1){const level=t<=0?0:1;if(!floors[level].solidClear(q,r))return false;nav.level=level;nav.stair=null;nav.base=level*RISE;return true;}
   // Stair shaft is intentionally free of furniture and interior walls.
   nav.base=t*RISE;return true;
  }
  if(!floors[nav.level].solidClear(q,r))return false;
  for(const s of STAIRS){
   if(!contains(s,q,r))continue;
   const t=progress(s,q),old=progress(s,p),margin=r/Math.abs(s.z1-s.z0);
   if(q.x<s.minX+r||q.x>s.maxX-r)return false;
   // Only enter from the matching landing. A side approach is blocked.
   if(nav.level===0){if(old>margin||t>margin*2.0&&old<=0)return false;if(t<0)return true;}
   else {if(old<1-margin||t<1-margin*2.0&&old>=1)return false;if(t>1)return true;}
   nav.stair=s;nav.base=clamp(t,0,1)*RISE;return true;
  }
  return true;
 }
 function resolve(old,wanted,r=RADIUS){
  let p=copy(old),dx=wanted.x-old.x,dz=wanted.z-old.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.075));
  for(let i=0;i<n;i++){let q={x:p.x+dx/n,z:p.z};if(attempt(p,q,r)){p.x=q.x;p.z=q.z;}q={x:p.x,z:p.z+dz/n};if(attempt(p,q,r)){p.x=q.x;p.z=q.z;}}
  p.y=clamp(wanted.y??p.y,0,bounds.maxClimb);return p;
 }
 function clipHand(a,b){const p=floors[nav.level].clipHand(a,b,!!nav.stair);if(nav.stair)p.x=clamp(p.x,nav.stair.minX+.09,nav.stair.maxX-.09);return p;}
 function surfaceAt(p){const s=nav.stair;if(s&&p.x>=s.minX-.1&&p.x<=s.maxX+.1)return clamp(progress(s,p),0,1)*RISE;return nav.level*RISE;}
 const environment={resolve,resolveHand:clipHand,surface:()=> 'floor',wallContact:()=>null,maxClimb:bounds.maxClimb,jumpHeight:2.15,jumpForwardSpeed:6.8,airCatch:true,interruptJump:true,pushProfile:{scale:1.45,singleCap:11.8,chordCap:16.5,forceSingle:8,forceChord:16,airDrag:.55,groundDrag:8.4,hopScale:1.16,assistScale:1.35},climbBounds:bounds,climbTarget:(...a)=>nav.stair?null:floors[nav.level].grip(...a)};
 return {floors,nav,spawn,spawnYaw:0,bounds,stairs:STAIRS,reset,resolve,clipHand,surfaceAt,environment,activeFloor:()=>floors[nav.level]};
}
