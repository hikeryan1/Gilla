// Small pure tracking helpers, tested independently of camera hardware.
export const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
export const damp=(current,target,dt,rate)=>current+(target-current)*(1-Math.exp(-Math.max(0,dt)*rate));
export const deadzone=(v,d)=>Math.sign(v)*Math.max(0,Math.abs(v)-d);

export function palmSize(l,aspect=4/3){
  const dist=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
  return (dist(l[0],l[9])+dist(l[5],l[17]))*.5;
}

// Front-camera frames are unmirrored, but our preview/world are mirrored.
// At acquisition, use the actual screen side, not a model-specific handedness convention.
// Learn which label corresponds to each slot only when both palms are clearly on their own sides.
export function createHandIdentity(){return {anchored:false,labels:[null,null]};}
export function assignHands(landmarks,handedness,previous,now,identity=createHandIdentity()){
  const detections=(landmarks||[]).map((points,i)=>({
    points,label:handedness?.[i]?.label,
    confidence:handedness?.[i]?.score??0
  })).filter(x=>x.points?.length===21).slice(0,2);
  const recent=previous.map(p=>!!p?.point&&now-p.time<650);
  const slots=[null,null];
  if(detections.length===2){
    const ordered=detections.slice().sort((a,b)=>b.points[0].x-a.points[0].x);
    const clearlySeparated=ordered[0].points[0].x>.54&&ordered[1].points[0].x<.46&&ordered[0].points[0].x-ordered[1].points[0].x>.20;
    const carrying=previous.some(p=>p?.held);
    if(clearlySeparated&&!carrying&&(!identity.anchored||!recent.some(Boolean))){
      identity.anchored=true;
      if(ordered[0].label&&ordered[1].label&&ordered[0].label!==ordered[1].label&&ordered.every(d=>d.confidence>=.5)){
        identity.labels=ordered.map(d=>d.label);
      }else identity.labels=[null,null];
      return ordered.map(d=>d.points);
    }
  }
  const cost=(d,slot)=>{
    const p=d.points[0],last=previous[slot],knownLabel=identity.labels[slot];
    const labelPenalty=knownLabel&&d.label&&knownLabel!==d.label?.trim()?(.28*Math.max(.4,d.confidence)):0;
    if(recent[slot]){
      // Velocity continuity also distinguishes two hands during a real crossing.
      const dt=clamp((now-last.time)/1000,0,.14);
      const x=last.point.x+(last.velocity?.x||0)*dt,y=last.point.y+(last.velocity?.y||0)*dt;
      const dist=Math.hypot(p.x-x,p.y-y);
      return dist*2.7+labelPenalty;
    }
    // An untracked hand starts on the corresponding visual side, regardless of unreliable labels.
    const center=slot===0?.72:.28;
    return Math.hypot(p.x-center,(p.y-.5)*.15)*2.1+(knownLabel&&d.label===knownLabel?0:labelPenalty*.65);
  };
  if(detections.length===1){
    const d=detections[0];slots[cost(d,0)<=cost(d,1)?0:1]=d.points;
  }else if(detections.length===2){
    const [a,b]=detections;
    if(cost(a,0)+cost(b,1)<=cost(a,1)+cost(b,0)){slots[0]=a.points;slots[1]=b.points;}
    else{slots[0]=b.points;slots[1]=a.points;}
  }
  return slots;
}

// Two-segment visual arm rig. Elbows remain on their own side of the torso,
// so the upper arms cannot interpenetrate when hands meet in front of the camera.
export function armElbow(side,shoulder,wrist){
  const midX=shoulder.x+(wrist.x-shoulder.x)*.48;
  return {
    x:side*Math.max(.26,side*midX+.12),
    y:shoulder.y+(wrist.y-shoulder.y)*.48-.18,
    z:shoulder.z+(wrist.z-shoulder.z)*.48
  };
}

export function faceSignal(landmarks){
  if(!landmarks||landmarks.length<3)return null;
  const a=landmarks[0],b=landmarks[1],nose=landmarks[2];
  const span=Math.max(.035,Math.hypot(a.x-b.x,a.y-b.y));
  const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
  if(!Number.isFinite(nose.x+nose.y+span))return null;
  return {yaw:(nose.x-cx)/span,pitch:(nose.y-cy)/span};
}
export function headRate(signal,baseline,sensitivity=1){
  if(!signal||!baseline)return {yaw:0,pitch:0};
  return {
    yaw:clamp(deadzone(signal.yaw-baseline.yaw,.055)*3.4*sensitivity,-1.5,1.5),
    pitch:clamp(deadzone(baseline.pitch-signal.pitch,.045)*.95*sensitivity,-.42,.42)
  };
}

// Sample-time rather than render-frame displacement, so movement works at variable FPS.
export function strokeSpeed(previous,current,dt){
  if(!previous||!current||dt<=0||dt>.35)return 0;
  const backward=(current.z-previous.z)/dt;
  const downward=(previous.y-current.y)/dt;
  return clamp(Math.max(0,backward-.30)*.90+Math.max(0,downward-.80)*.55,0,2.3);
}

export function adaptivePoint(old,next,dt){
  const distance=Math.hypot(next.x-old.x,next.y-old.y,next.z-old.z);
  if(distance<.004)return {...old};
  const speed=distance/Math.max(dt,.025);
  const rate=clamp(20+speed*8,20,66);
  return {
    x:damp(old.x,next.x,dt,rate),
    y:damp(old.y,next.y,dt,rate),
    z:damp(old.z,next.z,dt,Math.max(10,rate*.80))
  };
}

export function stableGrip(state,raw,now){
  if(raw!==state.candidate){state.candidate=raw;state.since=now;state.samples=1;}
  else state.samples++;
  if(state.samples>=2 && now-state.since>=16)state.value=state.candidate;
  return state.value;
}


// A short, bounded forward estimate compensates for frame capture/inference latency.
// Prediction drops away when the last observation becomes stale.
export function predictPoint(point,velocity,seconds,maxOffset=.13){
 const h=clamp(seconds,0,.075);
 const v={x:velocity.x*h,y:velocity.y*h,z:velocity.z*h};
 const length=Math.hypot(v.x,v.y,v.z),k=length>maxOffset?maxOffset/length:1;
 return {x:point.x+v.x*k,y:point.y+v.y*k,z:point.z+v.z*k};
}
export function createClapState(){
 return {armed:false,lastPair:null,anchor:null,lastClap:-Infinity,count:0};
}
export function clapPalm(l,aspect=4/3,open=true,depth=null){
 if(!l||l.length!==21)return null;
 const indices=[0,5,9,13,17];let x=0,y=0;
 for(const i of indices){x+=l[i].x;y+=l[i].y;}
 const size=palmSize(l,aspect);
 if(!Number.isFinite(size)||size<.005)return null;
 return {x:x/indices.length,y:y/indices.length,size,open,depth};
}
export function updateClap(state,left,right,now,aspect=4/3){
 let clapped=false,contact=false;
 // Never infer a clap from a disappearing hand. Two observed open palms
 // must actually approach one another laterally and reach contact.
 if(!left||!right||!left.open||!right.open){
  state.armed=false;state.anchor=null;state.lastPair=null;
  return {clapped,estimated:false,contact,count:state.count};
 }
 const palms=[left,right].sort((a,b)=>a.x-b.x),[a,b]=palms;
 const avg=Math.max(.025,(a.size+b.size)/2);
 const gap=(b.x-a.x)*aspect,dy=Math.abs(b.y-a.y);
 const distance=Math.hypot(gap,dy);
 const compatibleDepth=a.depth==null||b.depth==null||Math.abs(a.depth-b.depth)<.60;
 if(!compatibleDepth){state.armed=false;state.anchor=null;state.lastPair=null;return {clapped,estimated:false,contact,count:state.count};}
 const prior=state.lastPair;
 if(prior&&now-prior.time>370){state.armed=false;state.anchor=null;}
 if(gap>avg*2.15){
  // Keep the widest recent separation as the start of a real clap.
  if(!state.anchor||!state.armed||gap>state.anchor.gap||now-state.anchor.time>950)
   state.anchor={x:[a.x,b.x],gap,size:avg,time:now};
  state.armed=true;
 }
 const start=state.anchor;
 contact=distance<avg*1.10&&dy<avg*.65;
 if(state.armed&&start&&prior&&now-start.time<=950&&now-prior.time<320&&now-state.lastClap>280&&contact){
  const inward=[(a.x-start.x[0])*aspect,(start.x[1]-b.x)*aspect];
  // Raw inward travel, not a shrinking normalized distance as palms grow.
  const travel=start.gap-gap,closing=(prior.gap-gap)/Math.max(.016,(now-prior.time)/1000);
  if(Math.min(...inward)>start.size*.38&&travel>start.gap*.40&&closing>start.size*.35){
   state.armed=false;state.anchor=null;state.lastClap=now;state.count++;clapped=true;
  }
 }
 state.lastPair={gap,time:now};
 return {clapped,estimated:false,contact,count:state.count};
}

// Keep the virtual wrists in the usable part of the viewport even when a real hand
// moves off the camera's edge. The raw tracking target remains available for steering.
export function visibleHandPoint(point,aspect,fov=71){
  const z=clamp(point.z,-2.7,-.53),depth=-z,slope=Math.tan(fov*Math.PI/360);
  const maxX=Math.max(.10,depth*slope*Math.max(.35,aspect)*.87-.045);
  const maxY=Math.max(.12,depth*slope*.83-.075);
  return {x:clamp(point.x,-maxX,maxX),y:clamp(point.y,-maxY,maxY),z};
}

export function restingHandTarget(side,last,age,tracked){
  const rest={x:side*.47,y:-.48,z:-1.04};
  if(!last||!Number.isFinite(age))return rest;
  if(tracked&&age<=220)return {...last};
  const t=clamp((age-220)/520,0,1),ease=t*t*(3-2*t);
  return {x:last.x+(rest.x-last.x)*ease,y:last.y+(rest.y-last.y)*ease,z:last.z+(rest.z-last.z)*ease};
}

// Both hands should steer together, not when reaching for different objects.
// A larger, deliberate displacement is needed when only one actual hand is visible.
export function armSteering(samples,gain=1){
  const fresh=samples.filter(s=>s?.fresh);
  const eligible=fresh.filter(s=>s.open&&!s.held&&s.point&&s.neutral);
  if(!eligible.length||eligible.length!==fresh.length)return {yaw:0,pitch:0};
  const d=eligible.map(s=>({x:s.point.x-s.neutral.x,y:s.point.y-s.neutral.y}));
  let x=0,y=0;
  if(d.length>1){
    const agree=(a,b)=>Math.sign(a)===Math.sign(b)&&Math.min(Math.abs(a),Math.abs(b))>.10?(a+b)/2:0;
    // Converging hands are an interaction/clap, not a steering gesture.
    const pairSpace=Math.abs(eligible[0].point.x-eligible[1].point.x);
    if(pairSpace<.22)return {yaw:0,pitch:0};
    x=deadzone(agree(d[0].x,d[1].x),.16);
    y=deadzone(agree(d[0].y,d[1].y),.20);
    // A deliberate strong one-arm steering gesture also works while the other hand is neutral.
    const one=(a,b,threshold)=>Math.abs(a)>.52&&Math.abs(b)<.13?deadzone(a,threshold):Math.abs(b)>.52&&Math.abs(a)<.13?deadzone(b,threshold):0;
    if(!x)x=one(d[0].x,d[1].x,.49);
    if(!y)y=one(d[0].y,d[1].y,.54);
  }else{
    x=deadzone(d[0].x,.36);
    y=deadzone(d[0].y,.38);
  }
  // In Three.js a negative yaw is a turn to the player's right.
  return {yaw:x===0?0:clamp(-x*2.0*gain,-1.65,1.65),pitch:y===0?0:clamp(y*1.4*gain,-1.05,1.05)};
}

export function worldPalmMetrics(world){
  if(!world||world.length!==21||world.some(p=>!Number.isFinite(p.x+p.y+p.z)))return null;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  const length=(dist(world[0],world[9])+dist(world[5],world[17]))*.5;
  if(length<.012||length>.25)return null;
  const projected=palmSize(world,1);
  return {length,projection:clamp(projected/length,.58,1)};
}

// Metric 3D landmarks preserve finger shape when the palm rotates edge-on.
export function metricHandPoints(world,scale=.16){
  const metrics=worldPalmMetrics(world);if(!metrics)return null;
  const w=world[0],k=scale/metrics.length;
  return world.map(p=>({x:(w.x-p.x)*k,y:(w.y-p.y)*k,z:clamp((p.z-w.z)*k,-.19,.19)}));
}
