import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createImportedMap,IMPORTED_MAP_INFO} from '../imported-map-core.js';
import {trimBatchIndex,trimFurnitureMeshes} from '../imported-map-trim.js';
import {createHunter,createHunterGrid,stepHunter,HUNTER} from '../halls-hunter-core.js';
import {createRoomState,roomStep} from '../joy-room-core.js';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
test('supplied map chunks reconstruct a valid GLB with all original triangles and embedded textures',()=>{
 const gz=Buffer.concat(Array.from({length:IMPORTED_MAP_INFO.parts},(_,i)=>fs.readFileSync(new URL('../assets/maps/backrooms.glb.gz.'+String(i).padStart(2,'0'),import.meta.url))));
 const b=gunzipSync(gz);assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
 const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
 assert.equal(j.images.length,10);assert.equal(j.meshes[0].primitives.length,11);
 assert.equal(j.meshes[0].primitives.reduce((n,p)=>n+j.accessors[p.indices].count/3,0),198364);
 assert(j.images.every(x=>Number.isInteger(x.bufferView)));
 assert.deepEqual(IMPORTED_MAP_INFO.renderScale,[1.5,1.44/1.22,1.5]);
 assert(IMPORTED_MAP_INFO.dimensions[0]>89&&IMPORTED_MAP_INFO.dimensions[0]<90&&IMPORTED_MAP_INFO.dimensions[1]>79&&IMPORTED_MAP_INFO.dimensions[1]<80);
 assert.equal(IMPORTED_MAP_INFO.playerRadius,.24);
 const extent=[0,1,2].map(axis=>{let lo=Infinity,hi=-Infinity;for(const p of j.meshes[0].primitives){const a=j.accessors[p.attributes.POSITION];lo=Math.min(lo,a.min[axis]);hi=Math.max(hi,a.max[axis]);}return (hi-lo)*j.nodes[0].scale[axis]*IMPORTED_MAP_INFO.renderScale[axis];});
 assert(Math.abs(extent[0]-IMPORTED_MAP_INFO.dimensions[0])<.02);
 assert(Math.abs(extent[2]-IMPORTED_MAP_INFO.dimensions[1])<.02);
});
test('spawn and all ten imported patrol landmarks are connected and have actual wall clearance',()=>{
 const w=createImportedMap(),f=w.floors[0],grid=createHunterGrid(f);
 assert(f.clear(w.spawn,.48));assert(f.clear(w.hunterSpawn,.48));assert(dist(w.spawn,w.hunterSpawn)>20);
 const goals=[w.spawn,...w.patrol[0]];
 for(const a of goals)for(const b of goals){const path=grid.route(a,b);assert(path.length,'missing route '+JSON.stringify([a,b]));let p=a;for(const q of path){assert(f.line(p,q,.48));p=q;}}
});
test('imported hunter patrol explores both main and lower halls without crossing geometry',()=>{
 const h=createHunter({world:createImportedMap()}),f=h.world.floors[0],visited=new Set();let bottom=0;
 for(let i=0;i<24000;i++){stepHunter(h,{dt:1/60,player:{x:200,y:0,z:200}});assert(f.clear(h.pos,.48));visited.add(h.patrolIndex);bottom=Math.min(bottom,h.world.nav.base);}
 assert.equal(visited.size,h.patrol[0].length);assert(bottom<-9.0);
});
test('imported map has real walls that obstruct player motion and Grinner vision',()=>{
 const w=createImportedMap(),f=w.floors[0],h=createHunter({world:createImportedMap()});
 const a=w.hunterSpawn,grid=createHunterGrid(f),target=grid.cells.find(q=>f.clear(q,.48)&&dist(a,q)>4&&dist(a,q)<12&&!f.sight({...a,y:1.75},{...q,y:1.36}));
 assert(target);h.yaw=Math.atan2(-(target.x-a.x),-(target.z-a.z));stepHunter(h,{dt:1/60,player:target,playerBase:f.elevation(target),playerSpeed:0});assert.equal(h.mode,'patrol');
 const s={...a},q=w.resolve(s,{...target,y:0},.30);assert(f.clear(q,.30));assert(dist(q,target)>.30);
});
test('forward jump still launches and respects the supplied ceiling and floor',()=>{
 const w=createImportedMap(),s=createRoomState();Object.assign(s.pos,w.spawn);
 const trigger={left:false,right:false,available:{left:true,right:true}},f=w.floors[0];let apex=0;
 for(let i=0;i<280;i++){roomStep(s,{at:i*1000/120,dt:1/120,cameraOn:false,trigger,environment:w.environment,sensitivity:1.65,buttonControl:{mode:'split',profile:'rhythm',trigger,enabled:true},jumpControl:{pressed:i===8,available:true,enabled:true}});
  apex=Math.max(apex,s.pos.y);assert(f.clear(s.pos,IMPORTED_MAP_INFO.playerRadius));assert(s.pos.y+w.nav.base+1.42<=f.ceilingAt(s.pos)+.01);}
 assert.equal(w.environment.jumpHeight,2.50);assert(apex>2.45&&apex<=2.51);assert(s.travel>.5);assert.equal(s.pos.y,0);
});
test('virtual wall grips can be acquired on supplied solid wall faces',()=>{
 const w=createImportedMap(),f=w.floors[0],grid=createHunterGrid(f);let near=null;
 for(const p of grid.cells){if(!f.clear(p,.48)||f.elevation(p)<-1)continue;for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])if(f.grip(p,'left',yaw)){near={p,yaw};break;}if(near)break;}
 assert(near);const s=createRoomState();Object.assign(s.pos,near.p);const trigger={left:false,right:false,available:{left:true,right:true}},buttons={left:true,right:false,available:{left:true,right:true}};
 for(let i=0;i<80;i++)roomStep(s,{at:i*1000/120,dt:1/120,yaw:near.yaw,environment:w.environment,trigger,cameraOn:false,buttonControl:{mode:'split',profile:'rhythm',trigger,enabled:true},climbControl:{mode:'auto',buttons,enabled:true}});
 assert(s.wallClimb.pulls>=1);assert(s.pos.y>.3);assert(f.clear(s.pos,IMPORTED_MAP_INFO.playerRadius));
});

test('expanded map player collision fits narrower routes without allowing wall penetration',()=>{
 const w=createImportedMap(),f=w.floors[0],r=IMPORTED_MAP_INFO.playerRadius;
 const grid=createHunterGrid(f);let narrow=null;
 for(const p of grid.cells){if(narrow)break;for(let i=0;i<16;i++){const a=i*Math.PI/8;for(let d=.1;d<=1.2;d+=.08){const q={x:p.x+Math.cos(a)*d,z:p.z+Math.sin(a)*d,y:0};if(f.clear(q,r)&&!f.clear(q,.30)&&f.line(p,q,r)){narrow={p,q};break;}}if(narrow)break;}}
 assert(narrow,'no sample where new capsule fits and old capsule does not');
 const v=w.environment.resolve(narrow.p,narrow.q);
 assert(dist(v,narrow.q)<.01);
 assert(f.clear(v,r));
});

test('furniture triangle filtering preserves structure and all ten texture images',()=>{
 const gz=Buffer.concat(Array.from({length:IMPORTED_MAP_INFO.parts},(_,i)=>fs.readFileSync(new URL('../assets/maps/backrooms.glb.gz.'+String(i).padStart(2,'0'),import.meta.url))));
 const b=gunzipSync(gz),jsonLength=b.readUInt32LE(12);
 const j=JSON.parse(b.subarray(20,20+jsonLength).toString()),trim=IMPORTED_MAP_INFO.furnitureTrim;
 let removed=0,retained=0;
 const meshes=j.meshes[0].primitives.map(p=>{
  const name=j.materials[p.material].name,a=j.accessors[p.indices],v=j.bufferViews[a.bufferView],start=28+jsonLength+(v.byteOffset??0)+(a.byteOffset??0),Type=a.componentType===5125?Uint32Array:Uint16Array;
  const original=new Type(b.buffer.slice(b.byteOffset+start,b.byteOffset+start+a.count*Type.BYTES_PER_ELEMENT));
  const result=trimBatchIndex(original,trim[name]);removed+=original.length-result.length;retained+=result.length;
  if(!trim[name])assert.equal(result,original);
  return {isMesh:true,material:{name},geometry:{index:{array:original},setIndex(i){this.index=i},setDrawRange(start,count){this.drawRange={start,count}}},expected:result};
 });
 trimFurnitureMeshes({BufferAttribute:class{constructor(array){this.array=array}}},{traverse(fn){meshes.forEach(fn)}},trim);
 for(const m of meshes)assert.deepEqual(m.geometry.index.array,m.expected);
 assert.equal(removed/3,IMPORTED_MAP_INFO.removedTriangles);
 assert.equal(retained/3,161164);
 assert.equal(IMPORTED_MAP_INFO.removedFurniture,54);
 assert.equal(j.images.length,10);
});
test('removed furniture leaves traversable floor in hall, office, lower room and ramp',()=>{
 const w=createImportedMap(),f=w.activeFloor();
 assert(IMPORTED_MAP_INFO.freedFurnitureSamples.length>=7);
 for(const [x,z] of IMPORTED_MAP_INFO.freedFurnitureSamples)assert(f.clear({x,z},IMPORTED_MAP_INFO.playerRadius));
 const a={x:25.76,z:17.2,y:0},b={x:28.16,z:17.68,y:0};
 assert(f.line(a,b,IMPORTED_MAP_INFO.playerRadius));
 assert(dist(w.resolve(a,b),b)<.01);
});
