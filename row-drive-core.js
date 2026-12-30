// One or two open, horizontal palms. Input is relative to the body;
// virtual momentum is bounded, and stationary or lost tracking earns nothing.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
const norm=p=>Math.hypot(p.x,p.y,p.z);
export function horizontalPalm(image,world,aspect=4/3,was=false){
 const points=world?.length===21&&world.every(p=>Number.isFinite(p.x+p.y+p.z))?world:image?.map(p=>({x:p.x*aspect,y:p.y,z:p.z*aspect}));
 if(points?.length!==21||!points.every(p=>Number.isFinite(p.x+p.y+p.z)))return false;
 const n=cross(sub(points[5],points[17]),sub(points[9],points[0])),d=norm(n);
 return d>1e-7&&Math.abs(n.y)/d>(was?.49:.59);
}
// Independent left/right strokes. Small deliberate gestures are amplified
// in software; the camera estimates displacement and speed, not force.
const slot=()=>({last:null,stamp:-Infinity,seen:-Infinity,lastReal:-Infinity,origin:null,peak:null,active:false,armed:true,lastGood:-Infinity,progress:0,credited:0});
export const ROW_MAX_SPEED=10;
export function createRowDrive(){return {hands:[slot(),slot()],lastSide:null,lastStamp:-Infinity,lastStroke:-Infinity,speed:0,targetSpeed:0,pending:0,count:0,ready:false,readyMask:0,activeMask:0};}
export function stopRowMotion(s){s.speed=s.targetSpeed=s.pending=0;}
export function resetRowDrive(s){const count=s.count;Object.assign(s,createRowDrive());s.count=count;}
const valid=p=>p?.open&&(p.horizontal||p.relaxed)&&!p.blocked&&(p.height===undefined||p.height<.09)&&Number.isFinite(p.x+p.y+p.depth);
export function updateRowDrive(s,pair,stamp,now=stamp,gain=1){
 if(!Number.isFinite(stamp)||stamp<=s.lastStamp)return;
 if(now-stamp>300){resetRowDrive(s);return;}
 s.lastStamp=stamp;
 const candidates=[];s.ready=false;s.readyMask=0;s.activeMask=0;
 for(let i=0;i<2;i++){
  const p=pair?.[i],h=s.hands[i];
  if(!valid(p)){
   // A quick motion can obscure fingers for one or two frames. Keep the
   // previous verified sample briefly; absence itself never earns travel.
   if(p?.blocked||stamp-h.stamp>220)s.hands[i]=slot();
   continue;
  }
  if(p.estimated&&stamp-h.lastReal>165)continue;
  s.ready=true;h.seen=now;if(!p.estimated)h.lastReal=stamp;
  if(p.height===undefined||p.height<-.12)s.readyMask|=1<<i;
  const last=h.last,dt=(stamp-h.stamp)/1000;h.last={...p};h.stamp=stamp;
  if(!last||dt<.004||dt>.23||p.space!==last.space){h.origin=h.peak=p.depth;h.progress=h.credited=0;h.active=false;h.armed=true;continue;}
  const dz=p.depth-last.depth,dx=p.x-last.x,dy=p.y-last.y;
  if(Math.abs(dz)>.78||Math.hypot(dx,dy)>1.00){h.origin=h.peak=p.depth;h.active=false;h.armed=false;continue;}
  // A low wrist stroke has several independent cues. Palm size alone is
  // unreliable when the palm rotates; raw pose depth and downward wrist
  // travel supply alternatives. The recovery stroke never grants travel.
  const enhanced=Number.isFinite(p.height+last.height);
  let signed=dz,vertical=0;
  if(enhanced){
   const down=last.height-p.height;
   const freshPose=Number.isFinite(p.poseDepth+last.poseDepth)&&p.poseStamp>last.poseStamp;
   const bodyBack=freshPose?p.poseDepth-last.poseDepth:0;
   const lateral=Math.abs(dx);
   const palmBack=dz>0&&dz>lateral*.30?dz:0;
   const poseBack=bodyBack>.008&&bodyBack>lateral*.24?bodyBack:0;
   // Do not mistake a clap or pure side motion for a floor stroke.
   vertical=p.height<-.10&&down>.005&&down>lateral*.45?down*.67:0;
   const back=Math.max(palmBack,poseBack);
   signed=Math.max(back,vertical);
   if(down<-.018&&back<.035||dz<-.025&&bodyBack<.006&&vertical<.008)signed=Math.min(dz,down*.67,-.025);
   if(lateral>Math.max(.035,Math.abs(down)*1.9,Math.max(0,dz,bodyBack)*2.3))signed=0;
  }
  if(signed<-.011){
   h.origin=h.peak=p.depth;h.progress=h.credited=0;h.active=false;h.armed=true;continue;
  }
  const velocity=Math.max(0,signed)/dt;
  const directed=signed>.0025&&velocity>.085&&(enhanced||signed>Math.hypot(dx,dy)*.16);
  if(!directed){
   if(now-h.lastGood>150){if(h.active)h.armed=false;h.active=false;h.progress=h.credited=0;h.origin=h.peak=p.depth;}
   continue;
  }
  const onset=!h.active;
  if(enhanced)h.progress+=signed;
  else {if(!h.active)h.origin=Math.min(h.origin??p.depth,p.depth);h.progress=Math.max(0,p.depth-h.origin);}
  if(h.armed&&(!onset||h.progress>.014)){
   const excursion=Math.max(0,h.progress-h.credited);
   if(excursion<=.0001)continue;
   if(onset){h.active=true;s.count++;}
   h.credited=h.progress;h.peak=p.depth;
   h.lastGood=now;s.activeMask|=1<<i;
   candidates.push({i,distance:Math.min(excursion,p.estimated?.10:.30),velocity});
  }
 }
 if(!candidates.length)return;
 s.lastSide=candidates.length===2?'both':candidates[0].i;s.lastStroke=now;
 const g=clamp(gain,.2,4);
 let earned=0,rate=0;
 for(const c of candidates){
  // Distance follows excursion. Quick gestures primarily change how fast
  // the finite travel is delivered, rather than giving a huge extra boost.
  earned+=c.distance*1.85*g;
  rate+=clamp(c.velocity,.12,3.2)*3.2*Math.sqrt(g);
 }
 s.pending=clamp(s.pending+earned,0,Math.min(1.6,.75*g));
 s.targetSpeed=clamp(Math.max(s.targetSpeed,rate),.20,ROW_MAX_SPEED);
}
export function consumeRowDrive(s,now,dt){
 const d=clamp(dt,0,.075);
 if(now-s.lastStamp>270||now-s.lastStroke>320||s.pending<=.0001){stopRowMotion(s);return 0;}
 const desired=clamp(Math.max(s.targetSpeed,s.pending*16),.2,ROW_MAX_SPEED);
 s.speed=clamp(s.speed+(desired-s.speed)*(1-Math.exp(-d*55)),0,ROW_MAX_SPEED);
 const move=Math.min(s.pending,Math.max(.1,s.speed)*d,s.pending*(1-Math.exp(-d*28)));
 s.pending-=move;
 // No long low-speed drifting once the earned travel is nearly exhausted.
 if(s.pending<.002){const total=move+s.pending;stopRowMotion(s);return total;}
 s.targetSpeed*=Math.exp(-d*4);
 return move;
}
export function rowContactMask(s,now){return s.hands.reduce((mask,h,i)=>mask|(h.active&&now-h.lastGood<150&&now-h.seen<180?1<<i:0),0);}
export function rowReadyMask(s,now){return now-s.lastStamp<200?s.readyMask|rowContactMask(s,now):0;}
export function rowDriveLabel(s,now){
 if(now-s.lastStamp>270||!s.ready)return 'Lower relaxed palms · push back';
 if(s.pending>.005)return (s.lastSide==='both'?'Both hands':s.lastSide===0?'Left hand':'Right hand')+' · '+Math.round(s.pending*100)/100+' travel left';
 return 'One or both hands ready';
}
// Bridge a brief detailed-hand dropout only using a newly observed body
// wrist. Keep the same depth coordinate as the last verified hand.
export function bridgePalmSample(last,pose,stamp){
 if(!last||!pose||stamp-last.stamp>165||stamp-last.stamp<0||!last.open||(!last.horizontal&&!last.relaxed)||last.blocked||
    !Number.isFinite(last.poseDepth+pose.depth+pose.x+pose.y)||pose.stamp<=last.poseStamp||stamp-pose.stamp>145)return null;
 const shift=pose.depth-last.poseDepth;
 if(Math.abs(shift)>.45)return null;
 return {...last,x:pose.x,y:pose.y,depth:last.depth+shift,height:pose.height??last.height,estimated:true,poseDepth:pose.depth,poseStamp:pose.stamp};
}
export function createWallPush(){return {lastStamp:-Infinity,lastPush:-Infinity};}
export function virtualWallPush(s,contacts,velocity,stamp,now,gain=2.5){
 if(stamp<=s.lastStamp||now-stamp>220)return null;s.lastStamp=stamp;
 if(now-s.lastPush<330)return null;
 const hit=contacts.find(c=>!c.box.ref&&c.box.max.y-c.box.min.y>1.9&&Math.abs(c.normal.y)<.15&&c.into>.002&&-(velocity.x*c.normal.x+velocity.z*c.normal.z)>.24);
 if(!hit)return null;
 const n=hit.normal,speed=clamp(-(velocity.x*n.x+velocity.z*n.z)*3.4*clamp(gain,.5,4),2.5,6.5);
 s.lastPush=now;return {x:n.x*speed,z:n.z*speed,lift:clamp(speed*.43,1.1,2.8)};
}

// A nearby tall virtual surface can be a grip, including corridor partitions.
export function virtualWallHolds(p,boxes){
 const out=[];
 for(let i=0;i<boxes.length;i++){
  const b=boxes[i];if(b.ref||b.max.y-b.min.y<1.9||p.y<b.min.y+.13||p.y>b.max.y-.13)continue;
  for(const a of ['x','z']){
   const other=a==='x'?'z':'x';
   if(p[other]<b.min[other]-.12||p[other]>b.max[other]+.12)continue;
   for(const face of ['min','max']){
    const value=b[face][a],gap=Math.abs(p[a]-value);
    if(gap>.17)continue;
    const q={x:p.x,y:p.y,z:p.z,id:'surface:'+i+':'+a+':'+face};
    q[a]=value+(face==='min'?-.075:.075);out.push(q);
   }
  }
 }
 return out;
}
