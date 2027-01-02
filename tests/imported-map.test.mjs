import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createImportedMap,IMPORTED_MAP_INFO} from '../imported-map-core.js';
import {createHunter,createHunterGrid,stepHunter,HUNTER} from '../halls-hunter-core.js';
import {createRoomState,roomStep,ROOM} from '../joy-room-core.js';
import {MAP_FEATURES,resizeMapFeatures} from '../imported-map-features.js';
import {MAP_LAYOUT,preserveFurnitureSize} from '../imported-map-layout.js';
const S=IMPORTED_MAP_INFO.layoutScale,P=(x,z,y=0)=>({x:x*S,z:z*S,y});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
test('supplied map chunks reconstruct a valid GLB with all original triangles and embedded textures',()=>{
 const gz=Buffer.concat(Array.from({length:IMPORTED_MAP_INFO.parts},(_,i)=>fs.readFileSync(new URL('../assets/maps/backrooms.glb.gz.'+String(i).padStart(2,'0'),import.meta.url))));
 const b=gunzipSync(gz);assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
 const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
 assert.equal(j.images.length,10);assert.equal(j.meshes[0].primitives.length,11);
 assert.equal(j.meshes[0].primitives.reduce((n,p)=>n+j.accessors[p.indices].count/3,0),198364);
 assert(j.images.every(x=>Number.isInteger(x.bufferView)));
 assert.deepEqual(IMPORTED_MAP_INFO.renderScale,[1.5*S,1.44/1.22,1.5*S]);
 assert.equal(S,1.25);
 assert(IMPORTED_MAP_INFO.dimensions[0]>111&&IMPORTED_MAP_INFO.dimensions[0]<113&&IMPORTED_MAP_INFO.dimensions[1]>98&&IMPORTED_MAP_INFO.dimensions[1]<100);
 assert.equal(IMPORTED_MAP_INFO.playerRadius,.17);
 assert.equal(IMPORTED_MAP_INFO.bodyScale,.6);
 const extent=[0,1,2].map(axis=>{let lo=Infinity,hi=-Infinity;for(const p of j.meshes[0].primitives){const a=j.accessors[p.attributes.POSITION];lo=Math.min(lo,a.min[axis]);hi=Math.max(hi,a.max[axis]);}return (hi-lo)*j.nodes[0].scale[axis]*IMPORTED_MAP_INFO.renderScale[axis];});
 assert(Math.abs(extent[0]-IMPORTED_MAP_INFO.dimensions[0])<.02);
 assert(Math.abs(extent[2]-IMPORTED_MAP_INFO.dimensions[1])<.02);
});
test('spawn and all ten imported patrol landmarks are connected and have actual wall clearance',()=>{
 const w=createImportedMap(),f=w.floors[0],grid=createHunterGrid(f);
 assert(f.clear(w.spawn,.48));assert(f.clear(w.hunterSpawn,.48));assert(Math.hypot(dist(w.spawn,w.hunterSpawn),f.elevation(w.spawn)-f.elevation(w.hunterSpawn))>20);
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
 const s={...a},q=w.resolve(s,{...target,y:0},.30);assert(f.clear(q,.15));assert(dist(q,target)>.30);
});
test('forward jump still launches and respects the supplied ceiling and floor',()=>{
 const w=createImportedMap(),s=createRoomState();Object.assign(s.pos,w.spawn);
 const trigger={left:false,right:false,available:{left:true,right:true}},f=w.floors[0];let apex=0;
 for(let i=0;i<280;i++){roomStep(s,{at:i*1000/120,dt:1/120,cameraOn:false,trigger,environment:w.environment,sensitivity:1.65,buttonControl:{mode:'split',profile:'rhythm',trigger,enabled:true},jumpControl:{pressed:i===8,available:true,enabled:true}});
  apex=Math.max(apex,s.pos.y);assert(f.clear(s.pos,IMPORTED_MAP_INFO.playerRadius));assert(s.pos.y+w.nav.base+1.50*IMPORTED_MAP_INFO.bodyScale<=f.ceilingAt(s.pos)+.01);}
 assert.equal(w.environment.jumpHeight,2.50);assert(apex>2.45&&apex<=2.51);assert(s.travel>.5);assert.equal(s.pos.y,0);
});
test('virtual wall grips can be acquired on supplied solid wall faces',()=>{
 const w=createImportedMap(),f=w.floors[0],grid=createHunterGrid(f);let near=null;
 for(const p of grid.cells){if(!f.clear(p,.48)||f.elevation(p)<-1)continue;for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2])if(w.environment.climbTarget(p,'left',yaw,1.445*IMPORTED_MAP_INFO.bodyScale)){near={p,yaw};break;}if(near)break;}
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

test('original classroom and hall furniture is restored and solid again',()=>{
 const w=createImportedMap(),f=w.activeFloor();
 assert.equal(IMPORTED_MAP_INFO.removedTriangles,0);assert.equal(IMPORTED_MAP_INFO.removedFurniture,0);
 assert(MAP_LAYOUT.centers.filter(([x,z])=>!f.clear(P(x,z),IMPORTED_MAP_INFO.playerRadius)).length>=100);
 const view=fs.readFileSync(new URL('../imported-map-view.js',import.meta.url),'utf8');
 assert(!view.includes('trimFurnitureMeshes'));
});
test('new spawn is in the lower classroom, faces the rows of desks, and resets there',()=>{
 const w=createImportedMap(),f=w.activeFloor();
 assert.deepEqual(w.spawn,P(-33.6,-19.6));
 assert.equal(w.nav.base,-9.85);assert.equal(w.spawnYaw,-Math.PI/2);
 assert(f.clear(w.spawn,.48));
 const route=createHunterGrid(f).route(w.spawn,w.hunterSpawn);
 assert(route.length>0);
 let p={...w.spawn};
 for(const q of route){p=w.environment.resolve(p,{...q,y:0});assert(dist(p,q)<.10);}
 w.reset();assert.equal(w.nav.base,-9.85);
});
test('B jump clears a real 2.16 m ledge that blocks ground movement',()=>{
 const a=P(-17.6,-38.8),b=P(-15.04,-38.8);
 let w=createImportedMap(),q=w.resolve(a,b);assert(dist(q,b)>.5);
 w=createImportedMap();const s=createRoomState();Object.assign(s.pos,a);
 const trigger={left:false,right:false,available:{left:true,right:true}};let apex=0;
 for(let i=0;i<280;i++){
  roomStep(s,{at:i*1000/120,dt:1/120,yaw:-Math.PI/2,cameraOn:false,trigger,environment:w.environment,sensitivity:1.65,buttonControl:{mode:'split',profile:'rhythm',trigger,enabled:true},jumpControl:{pressed:i===8,available:true,enabled:true}});
  apex=Math.max(apex,s.pos.y+w.nav.base);
 }
 assert(apex>2.45&&apex<2.51);assert(s.pos.x>b.x+.3);assert.equal(s.pos.y,0);
});
test('a ledge can support a stationary avatar without snapping down through it',()=>{
 const w=createImportedMap(),a=P(-17.6,-38.8,2.45),b=P(-16.32,-38.8,2.45);
 const across=w.resolve(a,b);assert(dist(across,b)<.02);
 const land=w.resolve(across,{...across,y:2.05});
 assert(land.landed);assert.equal(land.y,0);assert(Math.abs(w.nav.base-2.16)<.03);
 const stay=w.resolve(land,land);assert(stay.landed);assert.equal(stay.y,0);assert(Math.abs(w.nav.base-2.16)<.03);
});
test('walking off a ledge preserves absolute height until gravity brings the avatar down',()=>{
 const w=createImportedMap(),a=P(-17.6,-38.8,2.45),b=P(-16.32,-38.8,2.45);
 const across=w.resolve(a,b),land=w.resolve(across,{...across,y:2.05});
 const off=w.resolve(land,P(-14.6,-38.8));assert(!off.landed);assert(Math.abs(off.y+w.nav.base-2.16)<.03);
 const end=w.resolve(off,{...off,y:0});assert(end.landed);assert.equal(end.y,0);
});
test('smaller avatar still moves with ZL and ZR in the lower classroom',()=>{
 const w=createImportedMap(),s=createRoomState();Object.assign(s.pos,w.spawn);
 for(let i=0;i<280;i++){const trigger={left:i%30<5&&i>=10,right:i%30<5&&i>=70,available:{left:true,right:true}};
 roomStep(s,{at:i*1000/120,dt:1/120,yaw:w.spawnYaw,cameraOn:false,trigger,environment:w.environment,sensitivity:1.65,buttonControl:{mode:'split',profile:'rhythm',trigger,enabled:true}});}
 assert(s.hopCount>=2);assert(s.travel>2);
});
test('legless avatar camera and body are low enough to fit beneath enlarged ladder rungs',()=>{
 const w=createImportedMap(),r=w.environment.bodyScale;
 assert(Math.abs(ROOM.eye*r-.852)<.001);
 const a=P(26.3,10.22),b=P(29.8,10.22),q=w.resolve(a,b);
 assert(dist(q,b)<.02);assert.equal(q.y,0);
 // Nearby rail/feet remain physically solid.
 const a2=P(26.3,9.52),b2=P(29.8,9.52);
 assert(dist(w.resolve(a2,b2),b2)>.5);
 // The old ladder location has no phantom blocker.
 assert(w.activeFloor().clear(P(28.08,12.56),IMPORTED_MAP_INFO.playerRadius));
});
test('widened staircase has a continuous usable lane up both flights',()=>{
 for(const x of [-18.5,-18.25,-18.05]){
  const w=createImportedMap();let p=P(x,-30.10),last=-9.85;
  for(let z=-30.05;z<-13.05;z+=.05){p=w.resolve(p,P(x,z));assert(Math.abs(p.z-z*S)<.08);assert(Math.abs(w.nav.base-last)<.51);last=w.nav.base;}
  assert(Math.abs(w.nav.base)<.03);assert.equal(p.y,0);
 }
});
test('new ladder accepts hand grips and alternating L/R climbing',()=>{
 const w=createImportedMap(),s=createRoomState();Object.assign(s.pos,P(29.04,9.57));
 const trigger={left:false,right:false,available:{left:true,right:true}};let top=0;
 for(let i=0;i<240;i++){
  const buttons={left:i%48<20,right:i%48>=24&&i%48<44,available:{left:true,right:true}};
  roomStep(s,{at:i*1000/120,dt:1/120,yaw:Math.PI/2,environment:w.environment,trigger,cameraOn:false,buttonControl:{mode:'split',profile:'rhythm',trigger,enabled:true},climbControl:{mode:'auto',buttons,enabled:true}});top=Math.max(top,s.pos.y+w.nav.base);
 }
 assert(s.wallClimb.pulls>=2);assert(top>.5);
});
test('runtime geometry resizing changes only ladder and stair ranges, not furniture or wall meshes',()=>{
 const gz=Buffer.concat(Array.from({length:IMPORTED_MAP_INFO.parts},(_,i)=>fs.readFileSync(new URL('../assets/maps/backrooms.glb.gz.'+String(i).padStart(2,'0'),import.meta.url))));const b=gunzipSync(gz),len=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+len).toString());
 const units=IMPORTED_MAP_INFO.sourceRenderScale.map(s=>s*.001);let changes=0;
 for(const primitive of j.meshes[0].primitives){
  const material=j.materials[primitive.material].name,a=j.accessors[primitive.attributes.POSITION],v=j.bufferViews[a.bufferView],off=28+len+(v.byteOffset??0)+(a.byteOffset??0);
  const original=new Int16Array(b.buffer.slice(b.byteOffset+off,b.byteOffset+off+a.count*6)),edited=new Int16Array(original);
  resizeMapFeatures(material,edited,units);
  const affected=[...MAP_FEATURES.ladder.parts,...MAP_FEATURES.stairs.parts].filter(p=>p[0]===material);
  for(let i=0;i<a.count;i++){const changed=original[i*3]!==edited[i*3]||original[i*3+1]!==edited[i*3+1]||original[i*3+2]!==edited[i*3+2];if(changed){changes++;assert(affected.some(([,s,n])=>i>=s&&i<s+n));}}
  for(const [,s,n] of affected)assert(edited.subarray(s*3,(s+n)*3).some((v,i)=>v!==original[s*3+i]));
 }
 assert(changes>5000);
});
function repeatedPush(start,yaw,frames,{both=false,oneTap=false}={}){
 const w=createImportedMap(),s=createRoomState();Object.assign(s.pos,start);let peak=0;
 for(let i=0;i<frames;i++){
  const pressed=oneTap?i>=8&&i<14:i%30<4;
  const trigger={left:pressed,right:both&&pressed,available:{left:true,right:true}};
  roomStep(s,{at:i*1000/120,dt:1/120,yaw,cameraOn:false,trigger,environment:w.environment,sensitivity:1.65,buttonControl:{mode:'split',profile:'rhythm',trigger,enabled:true}});
  peak=Math.max(peak,Math.hypot(s.velocity.x,s.velocity.z));
 }
 return {w,s,peak};
}
test('repeated actual single hand pushes ascend the lower classroom stairs, not just the direct resolver',()=>{
 const {w,s}=repeatedPush(P(-18.5,-30.1),Math.PI,1250);
 assert(s.pos.z>-13.53*S);assert(Math.abs(w.nav.base)<.05);assert(s.hopCount>10);
});
test('repeated pushes ascend the full long ramp and can descend it without getting stuck',()=>{
 const up=repeatedPush(P(-42,-29.5),Math.PI,2000);
 assert(up.s.pos.z>7.5*S);assert(Math.abs(up.w.nav.base)<.05);
 const down=repeatedPush(P(-42,8),0,2700);
 assert(down.s.pos.z<-28*S);assert(down.w.nav.base<-9);
});
test('single push is normal speed while a simultaneous two-hand push is much faster',()=>{
 const normal=repeatedPush(P(0,-26.96),0,130,{oneTap:true}),boost=repeatedPush(P(0,-26.96),0,130,{oneTap:true,both:true});
 assert(normal.peak>2.5&&normal.peak<5.6);
 assert(boost.peak>normal.peak*2);assert(boost.s.travel>normal.s.travel*2.5);
 assert.equal(normal.s.hopCount,1);assert.equal(boost.s.hopCount,1);
 const fast=repeatedPush(P(0,-26.96),0,480);assert(fast.peak<=5.6+.0001);
});
test('enlarged corridor aperture is two metres wide and traversable with actual push movement',()=>{
 const w=createImportedMap(),f=w.activeFloor(),a={x:-33.8,z:14.9,y:0},b={x:-33.8,z:17.3,y:0};
 assert(f.line(a,b,.30));
 const run=repeatedPush(a,Math.PI,360);
 assert(run.s.pos.z>b.z);
 assert(!f.line({x:-35,z:14.9,y:0},{x:-35,z:17.3,y:0},.15));
});
test('furniture compensation keeps original horizontal dimensions while moving centers with the layout',()=>{
 const gz=Buffer.concat(Array.from({length:IMPORTED_MAP_INFO.parts},(_,i)=>fs.readFileSync(new URL('../assets/maps/backrooms.glb.gz.'+String(i).padStart(2,'0'),import.meta.url))));const b=gunzipSync(gz),len=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+len).toString());
 const units=IMPORTED_MAP_INFO.sourceRenderScale.map(s=>s*.001);let checked=0;
 for(const primitive of j.meshes[0].primitives){
  const material=j.materials[primitive.material].name,a=j.accessors[primitive.attributes.POSITION],v=j.bufferViews[a.bufferView],off=28+len+(v.byteOffset??0)+(a.byteOffset??0);
  const original=new Int16Array(b.buffer.slice(b.byteOffset+off,b.byteOffset+off+a.count*6)),edited=new Int16Array(original);preserveFurnitureSize(material,edited,units);
  for(const [,start,count] of MAP_LAYOUT.parts.filter(p=>p[0]===material)){
   for(const axis of [0,2]){let lo=Infinity,hi=-Infinity,l2=Infinity,h2=-Infinity;for(let i=start;i<start+count;i++){lo=Math.min(lo,original[i*3+axis]);hi=Math.max(hi,original[i*3+axis]);l2=Math.min(l2,edited[i*3+axis]);h2=Math.max(h2,edited[i*3+axis]);}
    assert(Math.abs((hi-lo)*units[axis]-(h2-l2)*units[axis]*S)<.004);
   }
   checked++;
  }
 }
 assert(checked>250);
});
