import test from 'node:test';import assert from 'node:assert/strict';
import {createWideHalls,createWideFloor,SIZE,RISE,STAIRS,RADIUS} from '../wide-halls-core.js';
import {createRoomState,roomStep} from '../joy-room-core.js';
import {stepSandbox,createSandbox} from '../joy-sandbox-core.js';
const move=(w,p,dx,dz,n)=>{for(let i=0;i<n;i++)p=w.resolve(p,{...p,x:p.x+dx,z:p.z+dz});return p;};
test('two spacious distinct layouts with 300+ furniture pieces and large galleries',()=>{
 const w=createWideHalls();assert.equal(w.floors.length,2);assert(SIZE>=110);
 assert(w.floors.reduce((n,f)=>n+f.furniture.length,0)>300);
 assert(w.floors.every(f=>f.rooms.some(r=>r.w>38&&r.d>18)));
 assert(w.floors.every(f=>f.walls.length<150));assert.notDeepEqual(w.floors[0].furniture,w.floors[1].furniture);
 assert(w.floors[0].clear(w.spawn));assert.equal(w.nav.base,0);
});
test('circulation corridors and every room connect to each stair landing',()=>{
 const w=createWideHalls(),step=.5,n=SIZE/step;
 for(const f of w.floors){
  const coord=i=>({x:-SIZE/2+(i%n+.5)*step,z:-SIZE/2+(Math.floor(i/n)+.5)*step}),id=p=>Math.floor((p.x+SIZE/2)/step)+n*Math.floor((p.z+SIZE/2)/step);
  const available=new Uint8Array(n*n);let total=0;
  for(let i=0;i<n*n;i++)if(f.clear(coord(i),RADIUS)){available[i]=1;total++;}
  const start=id({x:-27,z:27}),q=[start],seen=new Set(q);assert(available[start]);
  for(let i=0;i<q.length;i++){const a=q[i],x=a%n,z=Math.floor(a/n);for(const b of [x>0?a-1:-1,x<n-1?a+1:-1,z>0?a-n:-1,z<n-1?a+n:-1]){
   if(b<0||!available[b]||seen.has(b)||!f.line(coord(a),coord(b),RADIUS))continue;seen.add(b);q.push(b);
  }}
  assert(q.length/total>.99,'accessible '+q.length+'/'+total);
  for(const r of f.rooms)assert(q.some(i=>{const p=coord(i);return (r.type==='stair'?p.x>r.x0+.7&&p.x<r.x1-.7&&p.z>r.z0+.7&&p.z<r.z1-.7:Math.abs(p.x-r.x)<2.5&&Math.abs(p.z-r.z)<2.5);}),r.name);
  for(const s of STAIRS){const sign=Math.sign(s.z1-s.z0),p={x:s.x,z:f.level===0?s.z0-sign*.9:s.z1+sign*.9};assert(seen.has(id(p)),'unreachable landing '+s.id);}
  // Cross corridors remain broad for their whole unmerged span.
  for(const x of [-26.5,-25,-24,-29])assert(f.line({x,z:-28},{x,z:-23.1},RADIUS));
 }
});
test('both stairs ascend and descend continuously, with no teleport or side entry',()=>{
 for(const s of STAIRS){const w=createWideHalls(),sign=Math.sign(s.z1-s.z0);let p={x:s.x,y:0,z:s.z0-sign*.7},last=0,sawStair=false;
  for(let i=0;i<230;i++){p=move(w,p,0,sign*.075,1);assert(w.nav.base>=last-1e-8);assert(w.nav.base-last<.04);if(w.nav.stair)sawStair=true;last=w.nav.base;}
  assert(sawStair);assert.equal(w.nav.level,1);assert.equal(w.nav.base,RISE);assert.equal(w.nav.stair,null);
  for(let i=0;i<230;i++){p=move(w,p,0,-sign*.075,1);assert(w.nav.base<=last+1e-8);assert(last-w.nav.base<.04);last=w.nav.base;}
  assert.equal(w.nav.level,0);assert.equal(w.nav.base,0);
  w.reset();p={x:s.maxX+.75,y:0,z:(s.z0+s.z1)/2};p=move(w,p,-.07,0,70);assert(p.x>=s.maxX+.29);assert.equal(w.nav.stair,null);
 }
});
test('furniture has solid collision and line-of-sight, and loose props stop at it',()=>{
 const f=createWideFloor(0),piece=f.furniture.find(b=>f.clear({x:b.x,z:b.minZ-1.0},.30)&&f.clear({x:b.x,z:b.maxZ+1.0},.30));
 assert(piece);const a={x:piece.x,y:0,z:piece.minZ-1},b={x:piece.x,y:0,z:piece.maxZ+1};
 assert(!f.clear(piece));assert(!f.line(a,b));assert(f.resolve(a,b).z<piece.minZ);
 const sb=createSandbox();sb.objects=sb.objects.slice(0,1);const o=sb.objects[0];o.pos={...a,y:o.r};o.velocity={x:0,y:0,z:9};
 for(let i=0;i<30;i++)stepSandbox(sb,{dt:.016,bounds:f.bounds,environment:f,player:{x:0,y:0,z:0}});
 assert(o.pos.z<piece.minZ&&f.clear(o.pos,o.r));
});
test('the same old Joy-Con push physics can traverse the staircase (keyboard assist)',()=>{
 const w=createWideHalls(),st=STAIRS[0],s=createRoomState();Object.assign(s.pos,{x:st.x,y:0,z:st.z0-.8});
 const yaw=Math.PI;let at=0,max=0;
 for(let i=0;i<1200;i++){at+=1000/120;roomStep(s,{dt:1/120,at,yaw,cameraOn:false,allow:false,environment:w.environment,assist:{yaw,gain:1.4},assistAllowed:true});max=Math.max(max,w.nav.base);if(w.nav.level===1&&!w.nav.stair)break;}
 assert.equal(max,RISE);assert.equal(w.nav.level,1);
});
test('both taller floors allow continuous wall climbing above the old ceiling with safe head clearance',()=>{
 const w=createWideHalls();
 for(const level of [0,1]){
  w.reset();w.nav.level=level;w.nav.base=level*RISE;
  const s=createRoomState();Object.assign(s.pos,{x:-27,y:0,z:-57.2});let max=0;
  for(let i=0;i<720;i++){
   const left=Math.floor(i/28)%2===0,buttons={left,right:!left,available:{left:true,right:true}};
   roomStep(s,{dt:1/120,at:i*1000/120,yaw:0,cameraOn:false,allow:false,environment:w.environment,climbControl:{buttons,enabled:true,mode:'auto'}});
   max=Math.max(max,s.pos.y);assert(s.pos.y+1.42<w.activeFloor().height);
  }
  assert(max>3.7);assert(max<=w.bounds.maxClimb+1e-6);assert.equal(w.nav.level,level);
 }
});
