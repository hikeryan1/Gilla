import test from 'node:test';import assert from 'node:assert/strict';
import {createBackrooms,CELL,SIDE,HEIGHT} from '../backrooms-core.js';
import {createNaturalPadArm,solveNaturalPadArm} from '../natural-pad-arm.js';
import {createStableArm} from '../stable-arm-core.js';
import {createRoomState,roomStep} from '../joy-room-core.js';
import {createSandbox,stepSandbox} from '../joy-sandbox-core.js';
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const buttons=(l,r)=>({left:l,right:r,available:{left:true,right:true}});
test('large original map is fully connected, walkable at each cell center and deterministic',()=>{
 const m=createBackrooms(),m2=createBackrooms();assert.equal(m.count,SIDE*SIDE);assert(m.bounds.maxX-m.bounds.minX>=100);assert.deepEqual(m.walls,m2.walls);
 let q=[m.spawnCell],seen=new Set(q);for(let i=0;i<q.length;i++){const a=q[i];assert(m.clear(m.center(a)));for(const id of m.adjacent(a)){assert(m.line(m.center(a),m.center(id),.30),'corridor '+a+' to '+id);if(!seen.has(id)){seen.add(id);q.push(id);}}}
 assert.equal(seen.size,m.count);assert(m.rooms.some(r=>r.kind==='hall'&&Math.max(r.w,r.d)>=9));assert(m.rooms.some(r=>r.w>=4&&r.d>=4));assert(m.lintels.length>100);
});
test('collision substeps prevent wall tunneling and palm clipping',()=>{
 const m=createBackrooms(),w=m.walls.find(w=>w.kind==='wall'&&w.w>CELL-.01&&Math.abs(w.x)<40&&Math.abs(w.z)<40);
 const a={x:w.x,y:0,z:w.z+1},b={x:w.x,y:0,z:w.z-3};assert(m.clear(a));let p=m.resolve(a,b);assert(p.z>w.z+.35);assert(m.clear(p));
 let h=m.clipHand(a,{...b,y:.7});assert(h.z>w.z+.16);
});
test('original button impulse is unchanged when unobstructed',()=>{
 const m=createBackrooms(),a=createRoomState(),b=createRoomState();Object.assign(b.pos,m.spawn);
 const run=(s,environment,pos)=>{let time=0;for(let i=0;i<45;i++){const tr=buttons(i>=9&&i<11,true);time+=1000/120;roomStep(s,{dt:1/120,at:time,yaw:0,cameraOn:false,allow:false,environment,buttonControl:{mode:'dual',profile:'rhythm',trigger:tr,enabled:true},sensitivity:1.65});}return [s.pos.x-pos.x,s.pos.y,s.pos.z-pos.z,s.hopCount]};
 const before={...a.pos};let aa=run(a,null,before),bb=run(b,m.environment,m.spawn);
 for(let i=0;i<4;i++)assert(Math.abs(aa[i]-bb[i])<1e-6,aa+' vs '+bb);
});
test('interior wall can be grabbed, climb remains within the ceiling',()=>{
 const m=createBackrooms();let p,yaw,g,wall;
 for(const w of m.walls){if(w.w<CELL-.01||Math.abs(w.z)>40||Math.abs(w.x)>40)continue;const a={x:w.x,y:0,z:w.z+.83};if(m.clear(a)&&m.grip(a,'left',0)){p=a;yaw=0;g=m.grip(a,'left',0);wall=w;break;}}
 assert(p&&g);assert(g.point.z>wall.z);assert.equal(g.type,'wall');const s=createRoomState();Object.assign(s.pos,p);
 let at=0,max=0,climbed=false;
 for(let i=0;i<220;i++){const tr=buttons(false,false),l=Math.floor(i/26)%2===0,r=!l;at+=1000/120;roomStep(s,{dt:1/120,at,yaw,cameraOn:false,allow:false,environment:m.environment,climbControl:{buttons:buttons(l,r),mode:'auto',enabled:true},buttonControl:{mode:'dual',profile:'rhythm',trigger:tr,enabled:true}});max=Math.max(max,s.pos.y);if(s.pos.y>.3)climbed=true;}
 assert(climbed);assert(max<=HEIGHT-1.76+1e-6);
});
test('sandbox props cannot travel through interior walls',()=>{
 const m=createBackrooms(),w=m.walls.find(w=>w.w>CELL-.01&&Math.abs(w.x)<40&&Math.abs(w.z)<40);
 const s=createSandbox();s.objects=s.objects.slice(0,1);const o=s.objects[0];o.pos={x:w.x,y:o.r,z:w.z+.9};o.velocity={x:0,y:0,z:-12};
 for(let i=0;i<18;i++)stepSandbox(s,{dt:.016,bounds:m.bounds,environment:m,player:m.spawn});
 assert(o.pos.z>w.z);assert(m.clear(o.pos,o.r));
});
test('natural arms keep segment lengths, separate elbows and ease off planted wrist',()=>{
 for(const side of ['left','right']){
  const sign=side==='left'?-1:1,shoulder={x:sign*.31,y:1.13,z:.06},state=createNaturalPadArm(),ik=createStableArm({upper:.73,lower:.72});
  let target={x:sign*.42,y:.058,z:-.73},pose=solveNaturalPadArm(state,ik,{side,shoulder,target,anchor:true});
  assert(d(pose.wrist,target)<1e-6);let free={x:sign*.68,y:1.4,z:-.94};
  let next=solveNaturalPadArm(state,ik,{side,shoulder,target:free,dt:1/60});assert(d(next.wrist,pose.wrist)<.14);
  for(let i=0;i<24;i++){const p=solveNaturalPadArm(state,ik,{side,shoulder,target:free,dt:1/60});assert(Math.abs(d(p.shoulder,p.elbow)-.73)<1e-7);assert(Math.abs(d(p.elbow,p.wrist)-.72)<1e-7);assert(sign*p.elbow.x>.09);}
  assert(d(state.last,free)<1e-6);
 }
});
