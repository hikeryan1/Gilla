// Static collision and navigation for the authorized GLB map. The raster
// comes from the supplied mesh; it preserves the floor heights of the ramp
// and lower room without requiring costly per-frame triangle intersections.
import {MAP_DATA as M} from './imported-map-data.js?v=50';
import {MAP_FEATURES} from './imported-map-features.js?v=50';
import {MAP_BARRIERS} from './imported-map-barriers.js?v=1';
import {MAP_LAYOUT} from './imported-map-layout.js?v=50';
const {nx,nz}=M,LAYOUT=MAP_LAYOUT.scale,cell=M.cell*LAYOUT,minX=M.minX*LAYOUT,minZ=M.minZ*LAYOUT,INVALID=-32768,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),N=nx*nz,PLAYER_RADIUS=M.playerRadius??.30,BODY_SCALE=M.bodyScale??1,BODY_HEIGHT=1.50*BODY_SCALE;
const point=(a)=>({x:a[0]*LAYOUT,y:0,z:a[1]*LAYOUT}),distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function decode(s){
 const a=Uint8Array.from(atob(s),c=>c.charCodeAt(0)),view=new DataView(a.buffer),out=new Int16Array(N);
 let j=0;for(let i=0;i<a.length;i+=4){const n=view.getUint16(i,true),v=view.getInt16(i+2,true);out.fill(v,j,j+n);j+=n;}
 if(j!==N)throw Error('Map collision size mismatch');return out;
}
const g=decode(M.ground),ceil=decode(M.ceiling),wallTop=decode(M.wallTop),wallBottom=decode(M.wallBottom),propTop=decode(M.propTop);
// Replace the old ladder's rectangular footprint with the larger ladder's
// true rail/rung spans. The hunter still routes around the solid footprint.
for(const k of MAP_LAYOUT.clear)propTop[k]=INVALID;
for(const [k,h] of MAP_LAYOUT.fill)propTop[k]=Math.max(propTop[k],h);
const ladderSpans=new Map(MAP_FEATURES.ladderCells.map(([i,...heights])=>[i,heights]));
for(let k=0;k<N;k++){
 const x=M.minX+(k%nx+.5)*M.cell,z=M.minZ+(Math.floor(k/nx)+.5)*M.cell;
 if(x>=27.16&&x<=29.04&&z>=11.98&&z<=13.38&&propTop[k]===258)propTop[k]=INVALID;
}
for(const [k,spans] of ladderSpans)propTop[k]=Math.max(propTop[k],...spans);
// Widen both wooden stair flights toward the open classroom by the same
// amount as the rendered geometry. Their existing wide landings stay put.
const stairWest=MAP_FEATURES.stairs.anchorX+(-17.9925-MAP_FEATURES.stairs.anchorX)*MAP_FEATURES.stairs.widthScale;
const flights=[[-29.724,-23.0385,-985,-492],[-20.211,-13.5255,-492,0]];
for(let k=0;k<N;k++){
 const x=M.minX+(k%nx+.5)*M.cell,z=M.minZ+(Math.floor(k/nx)+.5)*M.cell;
 const flight=flights.find(([a,b])=>z>=a-M.cell*.5&&z<=b+M.cell*.5);
 if(x<stairWest-M.cell*.5||x>MAP_FEATURES.stairs.anchorX+M.cell*.5||!flight)continue;
 const [a,b,lo,hi]=flight,expected=lo+(hi-lo)*Math.max(0,Math.min(1,(z-a)/(b-a)));
 const src=Math.floor(k/nx)*nx+Math.floor((-17.32-M.minX)/M.cell),sample=g[src];
 if(g[k]!==INVALID&&wallTop[k]===INVALID&&propTop[k]===INVALID)g[k]=Math.abs(sample-expected)<32?sample:Math.round(expected);
}
// The stair flights stay walkable: their sides and treads are handled above.
for(const [k,h] of MAP_BARRIERS){
 const x=M.minX+(k%nx+.5)*M.cell,z=M.minZ+(Math.floor(k/nx)+.5)*M.cell;
 const stairs=x>=stairWest-M.cell*2&&x<=MAP_FEATURES.stairs.anchorX+M.cell*2&&flights.some(([a,b])=>z>=a-M.cell*2&&z<=b+M.cell*2);
 if(!stairs&&!ladderSpans.has(k))propTop[k]=Math.max(propTop[k],h);
}
function featureBlocks(k,feet,head){
 const spans=ladderSpans.get(k);
 if(!spans)return propTop[k]!==INVALID&&propTop[k]/100>feet+.025;
 for(let i=0;i<spans.length;i+=2)if(spans[i+1]/100>feet+.025&&spans[i]/100<head-.025)return true;
 return false;
}
// Exact squared Euclidean distance transform over the raster. Compute once,
// not for each actor or frame.
function distanceField(solid){
 const a=new Float64Array(N),b=new Float64Array(N),len=Math.max(nx,nz),f=new Float64Array(len),o=new Float64Array(len),v=new Int32Array(len),z=new Float64Array(len+1);
 function edt(n){let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;for(let q=1;q<n;q++){
   let s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*(q-v[k]));while(s<=z[k]){k--;s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*(q-v[k]));}v[++k]=q;z[k]=s;z[k+1]=Infinity;
  }k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;o[q]=(q-v[k])**2+f[v[k]];}
 }
 for(let j=0;j<nz;j++){for(let i=0;i<nx;i++)f[i]=solid(j*nx+i)?0:1e8;edt(nx);for(let i=0;i<nx;i++)a[j*nx+i]=o[i];}
 for(let i=0;i<nx;i++){for(let j=0;j<nz;j++)f[j]=a[j*nx+i];edt(nz);for(let j=0;j<nz;j++)b[j*nx+i]=Math.max(0,Math.sqrt(o[j])*cell-cell*.71);}
 return new Float32Array(b);
}
const wallSolid=i=>g[i]===INVALID||wallTop[i]!==INVALID,solid=i=>wallSolid(i)||propTop[i]!==INVALID||ceil[i]===INVALID||ceil[i]-g[i]<182;
const wallClear=distanceField(wallSolid),clearance=distanceField(solid);
const bounds={minX,maxX:minX+nx*cell,minZ,maxZ:minZ+nz*cell,maxClimb:3.12};
function id(p){const x=Math.floor((p.x-minX)/cell),z=Math.floor((p.z-minZ)/cell);return x>=0&&z>=0&&x<nx&&z<nz?z*nx+x:-1;}
function pos(i){return {x:minX+(i%nx+.5)*cell,z:minZ+(Math.floor(i/nx)+.5)*cell};}
function elevation(p){
 const k=id(p);if(k<0||g[k]===INVALID)return null;
 // Smooth between closely spaced samples on the source ramp and stairs.
 const x=(p.x-minX)/cell-.5,z=(p.z-minZ)/cell-.5,i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;
 if(i>=0&&j>=0&&i+1<nx&&j+1<nz){
  const a=g[j*nx+i],b=g[j*nx+i+1],c=g[(j+1)*nx+i],d=g[(j+1)*nx+i+1];
  if(Math.min(a,b,c,d)!==INVALID&&Math.max(a,b,c,d)-Math.min(a,b,c,d)<=48)return ((1-v)*((1-u)*a+u*b)+v*((1-u)*c+u*d))/100;
 }
 return g[k]/100;
}
function clear(p,r=PLAYER_RADIUS){const k=id(p);return k>=0&&g[k]!==INVALID&&clearance[k]>=r;}
function ceilingAt(p){const k=id(p);return k>=0&&ceil[k]!==INVALID?ceil[k]/100:Infinity;}
function line(a,b,r=.025){
 const d=distance(a,b),n=Math.max(1,Math.ceil(d/.075));let last=elevation(a);
 if(last===null)return false;
 for(let i=0;i<=n;i++){const t=i/n,q={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},h=elevation(q);if(h===null||!clear(q,r)||Math.abs(h-last)>.50)return false;last=h;}return true;
}
function nearby(p,r,fn){
 const i=Math.floor((p.x-minX)/cell),j=Math.floor((p.z-minZ)/cell),n=Math.ceil(r/cell)+1;
 for(let zz=Math.max(0,j-n);zz<=Math.min(nz-1,j+n);zz++)for(let xx=Math.max(0,i-n);xx<=Math.min(nx-1,i+n);xx++){
  const k=zz*nx+xx,q=pos(k);if(distance(p,q)<=r+cell*.72&&fn(k,q)===false)return false;
 }return true;
}
function airClear(p,r=.48,y=0,actorHeight=2.25){
 const k=id(p),base=elevation(p);
 if(k<0||base===null||wallClear[k]<r||base+y+actorHeight>ceilingAt(p)-.045||y<0)return false;
 return nearby(p,r,(i)=>{if(g[i]===INVALID||wallTop[i]!==INVALID)return false;if(propTop[i]!==INVALID&&base+y<propTop[i]/100+.10)return false;return true;});
}
// A route straight through a wall: over its top where there is crawl room under
// the ceiling, or squeezed through an opening too narrow for a normal step.
function passage(a,b,r=.48){
 const base=elevation(a),d=distance(a,b);if(base===null||d<.5||d>4||!clear(a,r)||!clear(b,r))return null;
 let height=0,squeeze=false;const n=Math.ceil(d/.07);
 for(let i=1;i<n;i++){
  const q={x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n},k=id(q),h=elevation(q);
  if(k<0||g[k]===INVALID||h===null||Math.abs(h-base)>.5)return null;
  if(clear(q,r))continue;
  const top=Math.max(wallTop[k]===INVALID?-Infinity:wallTop[k]/100,propTop[k]===INVALID?-Infinity:propTop[k]/100);
  if(top===-Infinity){squeeze=true;continue;}
  if(ceil[k]/100-top<.45)return null;
  height=Math.max(height,top-base+.08);
 }
 return height||squeeze?{height,kind:height?'climb':'squeeze'}:null;
}
function sight(a,b){
 const start=elevation(a);if(start===null)return false;
 const d=distance(a,b),n=Math.max(1,Math.ceil(d/.09));
 for(let i=0;i<=n;i++){
  const t=i/n,p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},k=id(p),y=start+a.y+(b.y-a.y)*t;
  if(k<0||g[k]===INVALID||y<g[k]/100-.10||y>ceil[k]/100+.04)return false;
  if(wallTop[k]!==INVALID&&y<=wallTop[k]/100+.04&&y>=wallBottom[k]/100-.04)return false;
  if(propTop[k]!==INVALID&&y<propTop[k]/100+.08)return false;
 }
 return true;
}
function clipHand(a,b){
 const d=distance(a,b),n=Math.max(1,Math.ceil(d/.055)),p={...a,y:clamp(b.y,.045,Math.max(.1,ceilingAt(a)-(elevation(a)??0)-.05))};
 for(let i=1;i<=n;i++){const t=i/n,q={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};if(!clear(q,.055))break;p.x=q.x;p.z=q.z;}return p;
}
function axisNormal(a,q){const dx=a.x-q.x,dz=a.z-q.z;return Math.abs(dx)>Math.abs(dz)?{x:Math.sign(dx)||1,y:0,z:0}:{x:0,y:0,z:Math.sign(dz)||1};}
function grip(p,side,yaw,reach=1.445,scale=1,baseOverride=null){
 const sign=side==='left'?-1:1,c=Math.cos(yaw),s=Math.sin(yaw),base=baseOverride??elevation(p)??0,f={x:-s,z:-c},sh={x:p.x+(c*sign*.31+s*.06)*scale,y:p.y+1.13*scale,z:p.z+(-s*sign*.31+c*.06)*scale};
 let best=null,cost=Infinity;
 nearby(sh,reach,(k,q)=>{
  const rung=ladderSpans.get(k);if(wallTop[k]===INVALID&&!rung)return;
  const normal=axisNormal(p,q),facing=-(f.x*normal.x+f.z*normal.z);if(facing<.25)return;
  let y=clamp(sh.y+.60*scale,wallBottom[k]/100-base+.07,Math.min(wallTop[k]/100-base-.07,ceilingAt(p)-base-.12));
  if(rung){
   const goal=base+sh.y+.60*scale;let bestY=null,bestD=Infinity;
   for(let i=0;i<rung.length;i+=2){const yy=clamp(goal,rung[i]/100,rung[i+1]/100);if(Math.abs(yy-goal)<bestD){bestD=Math.abs(yy-goal);bestY=yy;}}
   if(bestY===null)return;y=bestY-base;
  }
  const anchor={x:q.x+normal.x*cell*.60,z:q.z+normal.z*cell*.60,y};
  const localX=(anchor.x-p.x)*c-(anchor.z-p.z)*s,d=Math.hypot(anchor.x-sh.x,anchor.y-sh.y,anchor.z-sh.z);if(sign*localX<.095*scale||d>reach-.035||anchor.y<sh.y-.20)return;
  const approach={x:anchor.x+normal.x*.17,z:anchor.z+normal.z*.17};if(rung){
   const n=Math.max(1,Math.ceil(distance(p,approach)/.08));
   for(let i=1;i<n;i++){const t=i/n,h={x:p.x+(approach.x-p.x)*t,z:p.z+(approach.z-p.z)*t};if(!bodyFits(h,base+p.y,.035,.12,.10))return;}
  }else if(!line(p,approach,.025))return;
  const score=d+(1-facing)*.36;if(score<cost){cost=score;best={point:anchor,normal,type:'wall',climb:true};}
 });
 return best;
}
function hunterWall(player){
 let best=null,score=Infinity;
 nearby(player,1.55,(k,q)=>{
  if(wallTop[k]===INVALID)return;const normal=axisNormal(player,q),axis=normal.x?'x':'z';
  const surface=q[axis]+normal[axis]*cell*.60,p={x:q.x+normal.x*.74,z:q.z+normal.z*.74,y:0};
  if(!clear(p,.48)||!line(player,p,.025))return;
  const d=distance(player,p);if(d<score){score=d;best={point:p,normal,surface,axis,maxY:Math.max(0,ceilingAt(p)-(elevation(p)??0)-2.3)};}
 });return best;
}
const floor={level:0,bounds,navStep:.60,height:4,clear,solidClear:clear,airClear,passage,line,sight,grip,clipHand,elevation,ceilingAt,hunterWall,walls:[],furniture:[],fixtures:[],holes:[]};
const sourceRenderScale=M.renderScale??[1,1,1];
const scaledPoint=a=>[a[0]*LAYOUT,a[1]*LAYOUT,a[2]];
export const IMPORTED_MAP_INFO={dimensions:M.dimensions.map(x=>x*LAYOUT),scale:M.sourceScale,parts:M.parts,sourceRenderScale,renderScale:[sourceRenderScale[0]*LAYOUT,sourceRenderScale[1],sourceRenderScale[2]*LAYOUT],layoutScale:LAYOUT,playerRadius:PLAYER_RADIUS,bodyScale:BODY_SCALE,spawnYaw:M.spawnYaw??0,removedFurniture:M.removedFurniture??0,removedTriangles:M.removedTriangles??0,furnitureTrim:M.furnitureTrim??{},freedFurnitureSamples:M.freedFurnitureSamples??[],lamps:M.lamps.map(([x,y,z])=>[x*LAYOUT,y,z*LAYOUT]),spawn:scaledPoint(M.spawn),hunter:scaledPoint(M.hunter),patrol:M.patrol.map(scaledPoint)};
// Player-only height-aware body collision. Low ledges and furniture retain
// their solid height, but can be cleared by the feet or used as landing
// surfaces. The hunter's planar navigation is unchanged.
function bodyFits(p,feet,r,height=BODY_HEIGHT,groundSlack=.10){
 const k=id(p),head=feet+height;
 if(k<0||g[k]===INVALID||head>ceilingAt(p)-.035)return false;
 return nearby(p,r,i=>{
  if(g[i]===INVALID||g[i]/100>feet+groundSlack)return false;
  if(ceil[i]!==INVALID&&head>ceil[i]/100-.035)return false;
  if(wallTop[i]!==INVALID&&wallTop[i]/100>feet+.025&&wallBottom[i]/100<head-.025)return false;
  if(featureBlocks(i,feet,head))return false;
  return true;
 });
}
function supportBelow(p,feet,r){
 let support=elevation(p);
 if(support===null)return null;
 nearby(p,r,i=>{
  const spans=ladderSpans.get(i),tops=spans?[wallTop[i],...spans.filter((_,j)=>j%2===1)]:[wallTop[i],propTop[i]];
  for(const top of tops)if(top!==INVALID&&top/100<=feet+.045) support=Math.max(support,top/100);
 });
 return support;
}
export function createImportedMap(){
 const spawn=point(M.spawn),hunterSpawn=point(M.hunter),nav={level:0,stair:null,base:elevation(spawn)??0};
 let last={...spawn};
 const reset=()=>{nav.level=0;nav.stair=null;nav.base=elevation(spawn)??0;last={...spawn};};
 function resolveHunter(old,wanted,r){
  const p={...old},dx=wanted.x-old.x,dz=wanted.z-old.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.06));
  const attempt=q=>{const a=elevation(p),b=elevation(q);return a!==null&&b!==null&&clear(q,r)&&Math.abs(b-a)<=.50;};
  for(let i=0;i<n;i++){const a={x:p.x+dx/n,z:p.z};if(attempt(a))p.x=a.x;const b={x:p.x,z:p.z+dz/n};if(attempt(b))p.z=b.z;}
  nav.base=elevation(p)??nav.base;p.y=clamp(wanted.y??p.y,0,Math.max(0,Math.min(bounds.maxClimb,ceilingAt(p)-nav.base-2.30)));last={...p};return p;
 }
 function resolveAvatar(old,wanted,r=PLAYER_RADIUS,followTerrain=false){
  if(distance(last,old)>.001)nav.base=elevation(old)??nav.base;
  // If the body is already wedged inside something, step out to the nearest
  // spot where it fits; otherwise every move from here would be rejected.
  const stand=elevation(old);
  if(stand!==null&&(old.y??0)<=.002&&Math.abs(nav.base-stand)<.02&&supportBelow(old,stand,r)<=stand+.01&&!bodyFits(old,stand,r,BODY_HEIGHT,.60)){
   for(let ring=.08;ring<=.8;ring+=.08)for(let i=0;i<16;i++){
    const q={x:old.x+Math.cos(i*Math.PI/8)*ring,z:old.z+Math.sin(i*Math.PI/8)*ring},h=elevation(q);
    if(h!==null&&Math.abs(h-stand)<=.50&&sight({...old,y:.6},{...q,y:.6+h-stand})&&bodyFits(q,h,r,BODY_HEIGHT,.60)){const shift=h-stand;nav.base=h;last={...q,y:0};return {...q,y:0,baseShift:shift,landed:true,ceilingHit:false};}
   }
  }
  const startBase=nav.base,oldFeet=startBase+(old.y??0),grounded=(old.y??0)<=.002&&(wanted.y??0)<=.002;
  const descending=(wanted.y??0)<=(old.y??0),requestedFeet=startBase+(wanted.y??0);
  let p={...old},feet=requestedFeet,landed=false,ceilingHit=false;
  // Cap the vertical part before trying horizontal motion.
  const ceiling=ceilingAt(p)-BODY_HEIGHT-.035;
  if(feet>ceiling){feet=ceiling;ceilingHit=true;}
  const candidate=(q,currentFeet)=>{
   const floorY=elevation(q);if(floorY===null)return null;
   let fy=currentFeet;
   const previousFloor=elevation(p),rise=previousFloor===null?Infinity:floorY-previousFloor;
   // A push is a short bound relative to the local walkable surface,
   // not a fixed global-height projectile. Follow genuine step/ramp
   // changes, but never raise the avatar through a vertical wall.
   const terrain=followTerrain&&previousFloor!==null&&Math.abs(rise)<=.50&&currentFeet>=previousFloor-.08&&currentFeet<=previousFloor+.54;
   if(terrain)fy=Math.max(floorY,currentFeet+rise);
   else if(grounded&&Math.abs(floorY-currentFeet)<=.50&&clear(q,r))fy=floorY;
   if(floorY>fy+.045)return null;
   const support=supportBelow(q,Math.max(oldFeet,currentFeet),r);
   // A downward sweep lands on the top it actually reaches, never snaps
   // up through a tall object or a floor above the jump.
   if(descending&&support!==null&&support>fy&&support<=oldFeet+.045)fy=support;
   if(!bodyFits(q,fy,r,BODY_HEIGHT,(grounded||terrain)?.60:.12))return null;
   return fy;
  };
  const dx=wanted.x-old.x,dz=wanted.z-old.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.055));
  for(let i=0;i<n;i++){
   for(const axis of ["x","z"]){
    const next={x:p.x,z:p.z};next[axis]+=(axis==="x"?dx:dz)/n;
    const fy=candidate(next,feet);if(fy!==null){p.x=next.x;p.z=next.z;feet=fy;}
   }
  }
  const floorY=elevation(p)??startBase,support=supportBelow(p,Math.max(oldFeet,feet),r)??floorY;
  if(descending&&feet<=support+.035&&(support<=oldFeet+.045||(followTerrain&&Math.abs(support-floorY)<.025&&floorY-startBase<=.50))){feet=support;nav.base=support;landed=true;}
  else if(grounded&&Math.abs(feet-floorY)<=.045){nav.base=floorY;landed=true;}
  else nav.base=floorY;
  p.y=Math.max(0,feet-nav.base);
  last={...p};
  return {...p,baseShift:nav.base-startBase,landed,ceilingHit};
 }
 const resolve=(old,wanted,r=PLAYER_RADIUS)=>r>=.45?resolveHunter(old,wanted,r):resolveAvatar(old,wanted,r);
 const handSurfaceAt=p=>supportBelow(p,nav.base,.055)??elevation(p)??nav.base;
 function clipAvatarHand(a,b){
  const base=nav.base,absY=Math.min(base+Math.max(.045,b.y),ceilingAt(a)-.05);
  const p={...a,y:absY-base},n=Math.max(1,Math.ceil(distance(a,b)/.055));
  for(let i=1;i<=n;i++){
   const t=i/n,q={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};
   if(!bodyFits(q,absY,.055,.035,.07))break;
   p.x=q.x;p.z=q.z;
  }
  return p;
 }
 function resolveFloorHand(a,b,shoulder,reach){
  const base=nav.base;
  // Project the virtual palm onto the actual tread/slope, not a flat
  // plane through the player's feet. Shorten a reach near the edge.
  for(const t of [1,.85,.70,.55,.40,.25,0]){
   const q={x:shoulder.x+(b.x-shoulder.x)*t,z:shoulder.z+(b.z-shoulder.z)*t};
   const h=supportBelow(q,base+.38,.025);if(h===null||Math.abs(h-base)>.52)continue;
   const target={...q,y:h-base+.058};
   if(Math.hypot(target.x-shoulder.x,target.y-shoulder.y,target.z-shoulder.z)>reach-.012)continue;
   if(!bodyFits(q,h+.058,.025,.035,.16))continue;
   return target;
  }
  return null;
 }
 const environment={resolve:resolveAvatar,resolveMovement:(a,b,options)=>resolveAvatar(a,b,PLAYER_RADIUS,!!options?.followTerrain),resolveHand:clipAvatarHand,resolveFloorHand,surface:()=> 'floor',wallContact:()=>null,bodyScale:BODY_SCALE,heightAware:true,maxClimb:bounds.maxClimb,jumpHeight:2.50,jumpForwardSpeed:6.8,airCatch:true,interruptJump:true,pushProfile:{scale:1,singleBase:3.4,singleCadence:1.45,singleCap:5.6,chordMultiplier:2.60,chordCap:14.5,forceSingle:5.5,forceChord:15,airDrag:.55,groundDrag:8.4,hopScale:1.08,assistScale:1.35},climbBounds:bounds,climbTarget:(p,side,yaw,reach)=>grip(p,side,yaw,reach,BODY_SCALE,distance(p,last)<.001?nav.base:null)};
 return {imported:true,floors:[floor],nav,spawn,spawnYaw:M.spawnYaw??0,hunterSpawn,patrol:[M.patrol.map(point)],bounds,stairs:[],reset,resolve,clipHand:clipAvatarHand,handSurfaceAt,surfaceAt:p=>elevation(p)??nav.base,environment,activeFloor:()=>floor};
}
