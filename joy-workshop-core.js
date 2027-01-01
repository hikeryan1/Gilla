// Original modular robot-toy workshop. Rigid manufactured modules disconnect
// at sockets, move as objects, and automatically return to their display.
const SIDES=['left','right'];
const v=(x=0,y=0,z=0)=>({x,y,z});
const add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z);
const sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const mul=(a,n)=>v(a.x*n,a.y*n,a.z*n);
const len=a=>Math.hypot(a.x,a.y,a.z);
const dist=(a,b)=>len(sub(a,b));
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const pair=()=>({left:false,right:false});
const index=()=>({left:null,right:null});
const read=(b,k)=>!!(b?.available?.[k]&&b[k]);
export const RESET_SECONDS=5;
export const MODULES=[
 {kind:'base',label:'Base module',offset:v(0,.38,0),r:.36,halfY:.35,core:true},
 {kind:'chassis',label:'Upper chassis',offset:v(0,.99,0),r:.39,halfY:.32,core:true},
 {kind:'sensor',label:'Sensor pod',offset:v(0,1.53,0),r:.30,halfY:.25,parent:'chassis'},
 {kind:'leftTool',label:'Left tool cartridge',offset:v(-.60,.80,.02),r:.31,halfY:.45,parent:'chassis'},
 {kind:'rightTool',label:'Right tool cartridge',offset:v(.60,.80,.02),r:.31,halfY:.45,parent:'chassis'}
];
const SPAWNS=[[0,1.60,0],[2.7,-.10,-.20],[-3.7,-3.2,.24],[3.7,-4.3,-.35]];
function oriented(p,yaw=0,roll=0){
 const a=Math.cos(roll),b=Math.sin(roll),x=p.x*a-p.y*b,y=p.x*b+p.y*a,c=Math.cos(yaw),s=Math.sin(yaw);
 return v(x*c+p.z*s,y,-x*s+p.z*c);
}
function makeStation(i,[x,z,yaw]){
 const origin=v(x,0,z),id='display-'+i;
 return {id,origin,yaw,resetAt:null,parts:MODULES.map(m=>({...m,id:id+'-'+m.kind,station:id,pos:add(origin,oriented(m.offset,yaw)),yaw,roll:0,velocity:v(),spin:0,detached:false,holder:null}))};
}
export function createWorkshop(){return {stations:SPAWNS.map((p,i)=>makeStation(i,p)),grip:pair(),hold:index(),targets:index(),previous:{grip:pair(),select:pair(),trigger:pair()},available:{grip:pair(),select:pair(),trigger:pair()},interlock:false,clock:0,notice:'',noticeUntil:0,operations:0};}
export function resetWorkshop(s){Object.assign(s,createWorkshop());}
export const allModules=s=>s.stations.flatMap(st=>st.parts);
const byId=(s,id)=>id?allModules(s).find(p=>p.id===id):null;
const notify=(s,text)=>{s.notice=text;s.noticeUntil=s.clock+2.2;};
function release(s,side,open=true){
 const p=byId(s,s.hold[side]);if(p?.holder===side)p.holder=null;
 s.hold[side]=null;if(open)s.grip[side]=false;
}
export function releaseWorkshop(s){for(const k of SIDES)release(s,k);s.targets=index();}
function nearest(s,k,hand,player,yaw){
 if(!hand)return null;
 const sign=k==='left'?-1:1,shoulder=add(player,oriented(v(sign*.31,1.13,.06),yaw));
 let best=null,score=Infinity;
 for(const p of allModules(s)){
  if(p.holder&&p.holder!==k)continue;
  const d=dist(hand,p.pos),forward=oriented(sub(p.pos,player),-yaw).z;
  if(d>p.r+.31||dist(p.pos,shoulder)>1.48+p.r||forward>.12)continue;
  const value=d-p.r*.25;
  if(value<score){best=p;score=value;}
 }return best;
}
function lock(s,k,p){s.hold[k]=p.id;s.grip[k]=true;p.holder=k;s.targets[k]=null;}
function detach(s,p){
 if(!p||p.detached)return false;
 p.detached=true;p.velocity=v();p.spin=0;
 const st=s.stations.find(x=>x.id===p.station);st.resetAt=s.clock+RESET_SECONDS;
 return true;
}
function snapshot(s,key,raw,enabled,virtual){
 const current=pair(),edge=pair();
 for(const k of SIDES){
  const ready=!!raw?.available?.[k],pressed=read(raw,k);
  // A reconnect or pause never synthesizes a button press.
  edge[k]=enabled&&ready&&(s.available[key][k]||read(virtual,k))&&pressed&&!s.previous[key][k];
  current[k]=pressed;s.available[key][k]=ready;s.previous[key][k]=pressed;
 }
 return {current,edge};
}
export function stepWorkshopControls(s,{dt=0,gripButtons,selectButtons,trigger,enabled=true,hands={},player=v(),yaw=0,propHeld={},anchors={},assist=null}={}){
 if(enabled)s.clock+=clamp(dt,0,.1);
 const grip=snapshot(s,'grip',gripButtons,enabled,assist?.grabButtons),select=snapshot(s,'select',selectButtons,enabled,assist?.selectButtons),tr=snapshot(s,'trigger',trigger,enabled,assist?.moduleTriggers);
 if(!enabled){
  releaseWorkshop(s);s.interlock=tr.current.left||tr.current.right;
  return {blocked:true,grabs:{...pair(),available:{...s.available.grip}}};
 }
 for(const k of SIDES){
  if(!s.available.grip[k]&&!s.available.select[k])release(s,k);
  if(anchors[k]?.type==='wall'&&s.hold[k])release(s,k);
  if(s.hold[k]&&!byId(s,s.hold[k]))release(s,k);
  const candidate=anchors[k]?null:nearest(s,k,hands[k],player,yaw);
  s.targets[k]=s.hold[k]?null:candidate?.id??null;
  if(grip.edge[k]){
   if(s.grip[k])release(s,k);
   else{
    s.grip[k]=true;
    if(candidate&&!propHeld[k])lock(s,k,candidate);
   }
  }
  if(select.edge[k]){
   if(propHeld[k])notify(s,'Release the held prop first');
   else if(s.hold[k])release(s,k);
   else if(candidate)lock(s,k,candidate);
   else notify(s,'Aim your hand at a nearby module');
  }
 }
 const l=byId(s,s.hold.left),r=byId(s,s.hold.right);
 const central=!!(l&&r&&!l.detached&&!r.detached&&l.station===r.station&&l.core&&r.core&&l.kind!==r.kind);
 if(central&&tr.current.left&&tr.current.right&&(tr.edge.left||tr.edge.right)){
  detach(s,l);detach(s,r);s.operations++;notify(s,'Central connector released');
 }else for(const k of SIDES){
  const p=byId(s,s.hold[k]);
  if(!p||p.detached||!tr.edge[k])continue;
  if(p.core)notify(s,'Hold the other chassis module and press both triggers');
  else if(detach(s,p)){s.operations++;notify(s,p.label+' disconnected');}
 }
 const busy=!!(s.hold.left||s.hold.right);
 if(busy||tr.current.left&&s.interlock||tr.current.right&&s.interlock)s.interlock=true;
 else if(!tr.current.left&&!tr.current.right)s.interlock=false;
 const blocked=busy||s.interlock;
 return {blocked,grabs:Object.fromEntries([...SIDES.map(k=>[k,!!s.grip[k]&&!s.hold[k]]),['available',{...s.available.grip}]])};
}
function collide(p,bounds){
 const a=p.pos,r=p.r,q=p.velocity,loX=bounds.minX+r,hiX=bounds.maxX-r,loZ=bounds.minZ+r,hiZ=bounds.maxZ-r;
 if(a.x<loX||a.x>hiX){a.x=clamp(a.x,loX,hiX);q.x*=-.31;}
 if(a.z<loZ||a.z>hiZ){a.z=clamp(a.z,loZ,hiZ);q.z*=-.31;}
 const h=Math.max(.15,Math.min(p.halfY,p.r)+Math.abs(Math.sin(p.roll))*.05);
 if(a.y<h){a.y=h;q.y=q.y<-.6?-q.y*.27:0;q.x*=.83;q.z*=.83;p.spin*=.75;}
 if(a.y>4.55-h){a.y=4.55-h;q.y=Math.min(0,q.y);}
}
function resetStation(s,st){
 for(const k of SIDES)if(byId(s,s.hold[k])?.station===st.id)release(s,k);
 for(const p of st.parts){p.detached=false;p.holder=null;p.pos=add(st.origin,oriented(p.offset,st.yaw));p.yaw=st.yaw;p.roll=0;p.velocity=v();p.spin=0;}
 st.resetAt=null;notify(s,'Display reassembled');
}
function syncChildren(st){
 const body=st.parts.find(p=>p.kind==='chassis');
 for(const p of st.parts)if(p.parent&&!p.detached){
  p.pos=add(body.pos,oriented(sub(p.offset,body.offset),body.yaw,body.roll));p.yaw=body.yaw;p.roll=body.roll;
 }
}
export function stepWorkshopPhysics(s,{dt=0,enabled=true,hands={},yaw=0,bounds}={}){
 if(!enabled||!bounds)return;
 const time=clamp(dt,0,.1);
 for(const st of s.stations){
  if(st.resetAt!==null&&s.clock>=st.resetAt){resetStation(s,st);continue;}
  for(const p of st.parts){
   if(!p.detached)continue;
   const h=hands[p.holder];
   if(p.holder&&h){
    const next=add(h,oriented(v(0,.015,-.115),yaw)),q=time>.001?mul(sub(next,p.pos),1/time):v();
    p.velocity=mul(q,Math.min(1,4.7/Math.max(.01,len(q))));p.pos=next;p.yaw=yaw;p.roll+=(0-p.roll)*(1-Math.exp(-time*12));p.spin=clamp(p.velocity.x*.7,-3,3);collide(p,bounds);
   }else{
    const n=Math.max(1,Math.ceil(time/.016)),step=time/n;
    for(let i=0;i<n;i++){p.velocity.y-=9.8*step;p.pos=add(p.pos,mul(p.velocity,step));p.roll+=p.spin*step;p.spin*=Math.exp(-step*1.3);collide(p,bounds);const drag=Math.exp(-(p.pos.y<p.halfY+.07?4:.28)*step);p.velocity.x*=drag;p.velocity.z*=drag;}
   }
  }
  syncChildren(st);
 }
 const free=allModules(s).filter(p=>p.detached&&!p.holder);
 for(let i=0;i<free.length;i++)for(let j=i+1;j<free.length;j++){
  const a=free[i],b=free[j],d=sub(b.pos,a.pos),n=Math.hypot(d.x,d.z),over=a.r+b.r-n;
  if(over<=0||Math.abs(d.y)>a.halfY+b.halfY)continue;
  const normal=n>.001?v(d.x/n,0,d.z/n):v(1,0,0);
  a.pos=add(a.pos,mul(normal,-over*.5));b.pos=add(b.pos,mul(normal,over*.5));collide(a,bounds);collide(b,bounds);
 }
 for(const st of s.stations)syncChildren(st);
}
export function workshopStatus(s,k){
 const p=byId(s,s.hold[k]);
 if(p)return p.detached?'holding '+p.label.toLowerCase():p.label.toLowerCase()+' selected';
 if(s.grip[k])return 'grip closed';
 return s.targets[k]?'module in reach':null;
}
export function workshopGripTarget(s,k){const p=byId(s,s.hold[k]);return p&&!p.detached?p.pos:null;}
