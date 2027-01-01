// Sector Zero: original single-floor research complex, metres in world space.
export const CELL=4, HEIGHT=3.65, RADIUS=.28;
export const GRID=[
 'SSSHLLL.CCC',
 'SSSHLLL.CCC',
 'AAAHHHHHCCC',
 'AAAHTTTHHHH',
 '...HTTTH.PP',
 'MMMH...H.PP',
 'MMMHWWWHHPP',
 'MMMHWWWH...',
 '...HHHHH...'
];
export const ZONES={
 A:{name:'ARRIVAL / TRANSIT',code:'A-01',theme:'transit'},
 S:{name:'SECURITY CONTROL',code:'S-02',theme:'security'},
 L:{name:'RESEARCH LABORATORY',code:'L-03',theme:'lab'},
 C:{name:'CONTAINMENT WARD',code:'C-04',theme:'containment'},
 T:{name:'OBSERVATION / MEDICAL',code:'T-05',theme:'medical'},
 M:{name:'MAINTENANCE',code:'M-06',theme:'service'},
 W:{name:'SUPPLY STORAGE',code:'W-07',theme:'storage'},
 P:{name:'POWER DISTRIBUTION',code:'P-08',theme:'power'},
 H:{name:'SERVICE CORRIDOR',code:'H-00',theme:'hall'},
 E:{name:'LIFT / ACCESS',code:'E-09',theme:'elevator'},
 V:{name:'VENTILATION DUCT',code:'V-10',theme:'vent'},
 R:{name:'RESTRICTED ARCHIVE',code:'R-11',theme:'archive'}
};
const key=(x,z)=>x+','+z;
export const edgeKey=(ax,az,bx,bz)=>[key(ax,az),key(bx,bz)].sort().join('|');
export const ROOM_DOORS=[
 [2,2,3,2],[2,1,3,1],[4,1,3,1],[5,1,5,2],
 [8,2,7,2],[9,2,9,3],[4,3,4,2],[6,4,7,4],
 [2,6,3,6],[4,6,3,6],[6,7,7,7],[9,6,8,6],[9,4,9,3],
 [1,1,1,2]
];
const openEdges=new Set(ROOM_DOORS.map(d=>edgeKey(...d)));
export const place=(x,z)=>({x:(x+.5)*CELL,z:(z+.5)*CELL});
export function tile(x,z,grid=GRID){return grid[z]?.[x]??'.';}
export function zoneAt(x,z,layout){return ZONES[tile(Math.floor(x/CELL),Math.floor(z/CELL),layout?.grid??GRID)]??null;}
export const zoneKey=(layout,x,z)=>tile(Math.floor(x/CELL),Math.floor(z/CELL),layout?.grid??GRID);
export function adjacent(x,z,nx,nz){
 const a=tile(x,z),b=tile(nx,nz);
 return a!=='.'&&b!=='.'&&(a===b||openEdges.has(edgeKey(x,z,nx,nz)));
}
const prop=(kind,x,z,w,d,rotation=0)=>({kind,x,z,w,d,rotation});
export function buildLayout(grid=GRID,doorDefs=ROOM_DOORS,addProps=null,level=0){
 const cells=[],walls=[],doors=[],solids=[],props=[],edges=new Set(doorDefs.map(d=>edgeKey(...d)));
 const rect=(x,z,w,d)=>({x,z,w,d,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
 function wall(x,z,axis,length,zoneA,zoneB,opening=false){
  if(opening){
   const vent=zoneA==='V'||zoneB==='V',width=vent?1.26:2.05,side=(length-width)/2;
   doors.push({id:doors.length,x,z,axis,width,zoneA,zoneB,vent,lift:zoneA==='E'||zoneB==='E',open:1,target:1});
   for(const sign of [-1,1]){
    const offset=sign*(width/2+side/2);
    wall(x+(axis==='x'?offset:0),z+(axis==='z'?offset:0),axis,side,zoneA,zoneB);
   }
   return;
  }
  walls.push({x,z,axis,length,zoneA,zoneB});
  solids.push(rect(x,z,axis==='x'?length:.24,axis==='z'?length:.24));
 }
 for(let z=0;z<grid.length;z++)for(let x=0;x<grid[z].length;x++){
  const zone=tile(x,z,grid);if(zone==='.')continue;
  const p=place(x,z);cells.push({...p,col:x,row:z,zone});
  for(const [dx,dz,axis] of [[1,0,'z'],[0,1,'x'],[-1,0,'z'],[0,-1,'x']]){
   const nx=x+dx,nz=z+dz,other=tile(nx,nz,grid);
   if(other!=='.'&&(dx<0||dz<0))continue;
   if(other===zone)continue;
   wall(p.x+dx*CELL/2,p.z+dz*CELL/2,axis,CELL,zone,other,other!=='.'&&edges.has(edgeKey(x,z,nx,nz)));
  }
 }
 // Props are placed deliberately away from door centers, with matching collision footprints.
 function add(kind,x,z,w,d,rotation=0){const p=prop(kind,x,z,w,d,rotation);props.push(p);solids.push(rect(x,z,w,d));}
 if(addProps)addProps(add,cells);else{
 // Reception lobby: desk, benches, luggage/security scanner and abandoned equipment.
 add('reception',3,10.1,4.2,1.05);add('bench',1.0,13.7,.6,3.15,Math.PI/2);
 add('locker',9.9,14.9,2.5,.75);add('cart',9.7,9.0,.75,.95);
 // Security: CCTV workstations, filing cabinets and equipment wall.
 add('security',4.8,1.0,6.6,1.1);add('rack',1,5.7,1.1,2.5,Math.PI/2);
 add('cabinet',10.8,1.2,.85,1.8,Math.PI/2);add('desk',5.8,5.3,2.6,1.1);
 // Lab: completely original equipment benches, glass sample cylinders and sink.
 add('lab',19.1,1.0,4.8,1.15);add('lab',25.5,1.0,4.3,1.15);
 add('lab',23.7,4.1,3.4,1.25);add('cabinet',27,6.4,.8,2.1,Math.PI/2);
 // Containment: empty tanks, viewing terminals and reinforced service machinery.
 add('pod',34.3,2.4,2.15,2.15);add('pod',38.3,2.4,2.15,2.15);
 add('pod',42.3,2.4,2.15,2.15);add('terminal',41.9,7.0,.9,.85);add('crate',33.2,6.4,.85,1.1);
 // Medical observation: empty examination beds, instrument trolley, equipment.
 add('medical',19.0,13.6,1.0,2.5);add('medical',23,13.6,1.0,2.5);
 add('lab',23.2,19,5.2,.9);add('cart',26,16.7,.75,.95);
 // Maintenance workshop and piping.
 add('workbench',4.7,21.2,6.2,1.15);add('rack',1,26.1,1.1,3.0,Math.PI/2);
 add('generator',7.3,26,2.8,1.45);add('crate',9.6,30.5,1.15,1.25);
 // Storage shelves with boxes at different heights.
 add('shelf',19.0,26.2,1.25,3.5,Math.PI/2);add('shelf',23.1,26.2,1.25,3.5,Math.PI/2);
 add('shelf',26.7,26.2,1.15,3.5,Math.PI/2);add('crate',18,30.7,1.2,1.1);
 // Power: generator banks and breaker panels on the wall.
 add('generator',38,18,2.65,1.45);add('generator',42,18,2.65,1.45);
 add('generator',38,22,2.65,1.45);add('rack',43,25.8,1.05,2.7,Math.PI/2);
}
 // Ventilation cells have actual narrow collision channels, not open rooms.
 for(const c of cells.filter(c=>c.zone==='V'))for(const side of [-1,1])solids.push(rect(c.x,c.z+side*1.32,CELL,1.36));
 return {grid,level,cells,walls,doors,solids,props,spawn:{x:6.3,z:10,yaw:-Math.PI/2}};
}
export function createFacility(){return buildLayout();}
export function blocked(layout,x,z,r=RADIUS,crouch=false){
 const zone=zoneKey(layout,x,z);if(zone==='.'||zone==='V'&&!crouch)return true;
 if(layout.level&&layout.doors.some(d=>doorBlocked(d,x,z,r)))return true;
 return layout.solids.some(a=>{
  const dx=x-Math.max(a.minX,Math.min(a.maxX,x)),dz=z-Math.max(a.minZ,Math.min(a.maxZ,z));
  return dx*dx+dz*dz<r*r;
 });
}
export function moveInFacility(layout,state,dx,dz,r=RADIUS){
 const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.11));
 for(let i=0;i<n;i++){
  const x=state.x+dx/n,z=state.z+dz/n;
  if(!blocked(layout,x,state.z,r,!!state.crouched))state.x=x;
  if(!blocked(layout,state.x,z,r,!!state.crouched))state.z=z;
 }
 return state;
}
export function createWalker(layout){return {...layout.spawn,pitch:0,vx:0,vz:0,bob:0,eye:1.68};}
export function stepWalker(layout,p,input,dt){
 dt=Math.min(.05,Math.max(0,dt));
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const sensitivity=clamp(input.sensitivity??1,.4,1.8);
 p.yaw-=clamp(input.lookX||0,-1,1)*2.15*dt*sensitivity;p.pitch=clamp(p.pitch+clamp(input.lookY||0,-1,1)*1.65*dt*sensitivity,-1.44,1.44);
 const x=input.x||0,z=input.forward||0,n=Math.max(1,Math.hypot(x,z));
 p.crouched=!!input.crouch||zoneKey(layout,p.x,p.z)==='V';
 const speed=p.crouched?1.8:input.sprint?5.5:3.3;
 const tx=(Math.cos(p.yaw)*x-Math.sin(p.yaw)*z)*speed/n,tz=(-Math.sin(p.yaw)*x-Math.cos(p.yaw)*z)*speed/n;
 const smoothing=1-Math.exp(-dt*18);
 p.vx+=(tx-p.vx)*smoothing;p.vz+=(tz-p.vz)*smoothing;
 if(Math.abs(p.vx)<.005)p.vx=0;if(Math.abs(p.vz)<.005)p.vz=0;
 const beforeX=p.x,beforeZ=p.z;moveInFacility(layout,p,p.vx*dt,p.vz*dt);
 const distance=Math.hypot(p.x-beforeX,p.z-beforeZ);p.bob+=distance*2.6;
 p.eye+=((p.crouched?1.02:1.68)-p.eye)*(1-Math.exp(-dt*12));
 return distance;
}

// The two moving door panels retreat into the wall. Collision follows their
// actual clear opening; vent mouths stay open and require crouching.
export function doorBlocked(d,x,z,r=RADIUS){
 if(d.vent||d.open>=.999)return false;
 const across=d.axis==='x'?x-d.x:z-d.z,depth=d.axis==='x'?z-d.z:x-d.x;
 if(Math.abs(depth)>.115+r||Math.abs(across)>d.width/2+r)return false;
 return Math.abs(across)+r>d.width/2*d.open;
}
export function doorNearPlayer(d,p){
 const across=d.axis==='x'?p.x-d.x:p.z-d.z,depth=d.axis==='x'?p.z-d.z:p.x-d.x;
 return Math.abs(across)<d.width/2+RADIUS&&Math.abs(depth)<.55;
}
export function toggleDoor(d,p){
 if(d.vent)return false;
 if(d.target>.5&&doorNearPlayer(d,p))return false;
 d.target=d.target>.5?0:1;return true;
}
export function stepDoors(layout,p,dt){
 for(const d of layout.doors){
  if(d.vent)continue;
  if(d.target===0&&d.open>.001&&doorNearPlayer(d,p))d.target=1;
  const diff=d.target-d.open;d.open+=Math.sign(diff)*Math.min(Math.abs(diff),dt*1.55);
 }
}
