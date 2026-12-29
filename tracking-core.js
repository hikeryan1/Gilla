// Small pure tracking helpers, tested independently of camera hardware.
export const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
export const damp=(current,target,dt,rate)=>current+(target-current)*(1-Math.exp(-Math.max(0,dt)*rate));
export const deadzone=(v,d)=>Math.sign(v)*Math.max(0,Math.abs(v)-d);

export function palmSize(l,aspect=4/3){
  const dist=(a,b)=>Math.hypot((a.x-b.x)*aspect,a.y-b.y);
  return (dist(l[0],l[9])+dist(l[5],l[17]))*.5;
}

// Hands labels refer to a mirrored selfie image. We send unmirrored video.
// Continuity keeps identities stable during brief classifier flicker or crossing.
export function assignHands(landmarks,handedness,previous,now){
  const detections=(landmarks||[]).map((points,i)=>({
    points,label:handedness?.[i]?.label,
    confidence:handedness?.[i]?.score??0
  })).filter(x=>x.points?.length===21).slice(0,2);
  const cost=(d,slot)=>{
    const p=d.points[0], last=previous[slot];
    const expected=d.label==='Right'?0:d.label==='Left'?1:null;
    const prior=last?.point&&(now-last.time)<800;
    const continuity=prior?Math.hypot(p.x-last.point.x,p.y-last.point.y)*1.45:0;
    const labelPenalty=expected===null?0:(expected===slot?0:(prior ? .16 : .45)*Math.max(.5,d.confidence));
    const spatial=prior?0:(slot===0?Math.max(0,.5-p.x):Math.max(0,p.x-.5))*.2;
    return continuity+labelPenalty+spatial;
  };
  const slots=[null,null];
  if(detections.length===1){
    const d=detections[0];slots[cost(d,0)<=cost(d,1)?0:1]=d.points;
  }else if(detections.length===2){
    const [a,b]=detections;
    if(cost(a,0)+cost(b,1)<=cost(a,1)+cost(b,0)){slots[0]=a.points;slots[1]=b.points;}
    else{slots[0]=b.points;slots[1]=a.points;}
  }
  return slots;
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
  if(distance<.014)return {...old};
  const speed=distance/Math.max(dt,.025);
  const rate=clamp(6+speed*2.8,6,22);
  return {
    x:damp(old.x,next.x,dt,rate),
    y:damp(old.y,next.y,dt,rate),
    z:damp(old.z,next.z,dt,Math.max(4,rate*.68))
  };
}

export function stableGrip(state,raw,now){
  if(raw!==state.candidate){state.candidate=raw;state.since=now;state.samples=1;}
  else state.samples++;
  if(state.samples>=2 && now-state.since>=35)state.value=state.candidate;
  return state.value;
}
