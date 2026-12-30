// Two-hand lift and backward sweep locomotion. All positions are local AI
// landmarks in shoulder-relative coordinates; screen-only input is a fallback.
import {clamp} from './tracking-core.js?v=0.6.1';
import {handPushSample,posePushSample} from './push-core.js?v=0.6.1';
const finite=Number.isFinite;
const avg=v=>(v[0]+v[1])*.5;
const width=p=>Math.abs(p[1].x-p[0].x);
const sign=p=>Math.sign(p[1].x-p[0].x);
const wrist=p=>p?.wrist!==false&&p&&finite(p.x+p.y);
const elbow=p=>p?.elbow&&finite(p.elbow.x+p.elbow.y);
const whole=p=>p?.length===2&&p.every(wrist);
const makeTrack=()=>({last:-Infinity,peak:null,history:[],lastPair:null});
export function createSweepGesture(){return {tracks:{pose:makeTrack(),hands:makeTrack()},lastPacket:-Infinity,lastStroke:-Infinity,lastCapture:-Infinity,until:-Infinity,speed:0,count:0,progress:0};}
export function resetSweepGesture(s){const count=s.count;Object.assign(s,createSweepGesture(),{count});}
function clearPeaks(s){for(const t of Object.values(s.tracks)){t.peak=null;t.history=[];}s.progress=0;}
function project(frame,p){
 if(!frame||!p||!finite(p.x+p.y))return null;
 const scale=.74/Math.max(.09,frame.span);
 return {x:(frame.center.x-p.x)*frame.aspect*scale,y:(frame.center.y-p.y)*scale};
}
export function handSweepSample(wristPoint,size,frame,aspect,elbowPoint=null,flags={}){
 const p=handPushSample(wristPoint,size,frame,aspect,flags);
 return p?{...p,wrist:true,space:frame?'torso':'camera',elbow:project(frame,elbowPoint)}:null;
}
export function poseSweepSample(frame,wristPoint,shoulder,elbowPoint,worldWrist,worldShoulder,worldElbow,flags={}){
 const p=wristPoint?posePushSample(frame,wristPoint,shoulder,elbowPoint,worldWrist,worldShoulder,worldElbow,flags):null;
 const e=project(frame,elbowPoint);
 if(!p&&!e)return null;
 return {...p,...flags,wrist:!!p,elbow:e,space:'torso'};
}
// Hands around shoulder/face level, clearly separated rather than clapping.
// Two raised hands can arm immediately, even if the lower starting pose was
// cropped out of the webcam. No guessed depth or complete skeleton required.
export function raisedSweepPair(p){
 if(!whole(p)||p.some(v=>v.held)||p.some(v=>v.space!=='torso'))return false;
 const w=width(p),ys=p.map(v=>v.y);
 return w>=.22&&w<1.8&&Math.min(...ys)>-.17&&avg(ys)>-.055&&Math.abs(ys[0]-ys[1])<.40&&Math.abs(avg(p.map(v=>v.x)))<.58;
}
function liftFrom(a,b){
 if(!whole(a)||!whole(b)||a[0].space!==b[0].space||sign(a)!==sign(b))return false;
 const rise=b.map((p,i)=>p.y-a[i].y),w=width(b);
 return w>.22&&w<1.9&&width(a)>.16&&w>width(a)*.55&&Math.min(...rise)>.085&&avg(rise)>.135;
}
function snapshot(p){return p.map(v=>v?{...v,elbow:v.elbow?{...v.elbow}:null}:null);}
function isNearRaised(a,b){
 return whole(a)&&whole(b)&&sign(a)===sign(b)&&Math.abs(width(a)-width(b))<.17&&b.every((v,i)=>Math.abs(v.y-a[i].y)<.08);
}
function elbowPrep(p){return whole(p)&&p.every(v=>elbow(v)&&v.y-v.elbow.y>.07);}
function assess(peak,p,source,stamp){
 const a=peak.p,elapsed=stamp-peak.t;
 if(elapsed<22||stamp-peak.seen>520||stamp-peak.t>1600)return null;
 if(p.some(v=>v?.held||v&&v.space!==peak.space))return null;
 if(whole(p)&&(width(p)<Math.max(.17,width(a)*.52)||sign(a)!==sign(p)))return {reject:true};
 const direction=[-sign(a),sign(a)];
 const measured=p.map((v,i)=>{
  const old=a[i];
  // A visible elbow is an actual observation, not a guessed wrist. Evaluate
  // each limb against the same anatomical joint at the raised anchor.
  if(wrist(v))return {down:old.y-v.y,out:(v.x-old.x)*direction[i],depth:source===peak.source&&finite(v.depth)&&finite(old.depth)?v.depth-old.depth:null,wrist:true};
  if(elbow(v)&&elbow(old))return {down:old.elbow.y-v.elbow.y,out:(v.elbow.x-old.elbow.x)*direction[i],depth:null,wrist:false};
  return null;
 });
 // The two AI workers may see opposite arms on neighboring frames. Keep
 // a very short per-limb evidence window, never substitute a guessed point
 // for an arm that has not actually been observed moving.
 if(!measured.some(Boolean))return null;
 peak.evidence??=[null,null];
 for(let i=0;i<2;i++)if(measured[i]&&(!peak.evidence[i]||stamp>=peak.evidence[i].t))peak.evidence[i]={...measured[i],t:stamp};
 const sides=measured.map((v,i)=>v||((peak.evidence[i]&&Math.abs(stamp-peak.evidence[i].t)<=145)?peak.evidence[i]:null));
 if(!sides.every(Boolean))return null;
 const down=sides.map(v=>v.down),out=sides.map(v=>v.out),depth=sides.map(v=>v.depth);
 const bothWrists=sides.every(v=>v.wrist),fall=avg(down),spread=out[0]+out[1];
 const outward=Math.min(...out)>-.05&&spread>.125&&Math.max(...out)>.065;
 const backward=depth.every(finite)&&Math.min(...depth)>.040&&avg(depth)>.095;
 // The demonstrated stroke is fast: both hands open outward and move down,
 // often crossing the bottom/side of the frame within one inference interval.
 const normal=bothWrists&&Math.min(...down)>.048&&fall>.09&&outward;
 const deeper=bothWrists&&Math.min(...down)>.10&&fall>.16&&backward;
 const early=bothWrists&&peak.confirmed&&Math.min(...out)>.085&&spread>.25&&Math.min(...down)>-.025&&fall>.022;
 // If a detailed hand vanishes, require independently visible elbow motion
 // on that side. Two simultaneous tracking dropouts alone never walk.
 const armsOnly=!bothWrists&&peak.confirmed&&Math.min(...down)>.065&&fall>.115&&Math.min(...out)>-.10&&(spread>.065||fall>.20);
 // A compact push with little vertical motion is also allowed when the
 // raised pair has clear simultaneous depth change and some downward travel.
 const compact=bothWrists&&peak.confirmed&&backward&&Math.min(...depth)>.09&&avg(depth)>.15&&Math.min(...down)>-.025&&fall>.035;
 const progress=clamp(Math.max(fall/.20,spread/.28)*Math.max(0,Math.min(1,(Math.min(...down)+.04)/.10)),0,1);
 return {hit:normal||deeper||early||armsOnly||compact,progress,strength:Math.max(fall,spread*.65,backward?avg(depth):0)};
}
function bestPeak(s,source,p,stamp){
 const own=s.tracks[source].peak,other=s.tracks[source==='pose'?'hands':'pose'].peak;
 return [own,other].filter(h=>h&&stamp>=h.t&&p.some(v=>v?.space===h.space)&&stamp-h.seen<=520&&(h.source===source||h.space==='torso'));
}
export function sweepArmed(s,now){
 return Object.values(s.tracks).some(t=>t.peak&&now-t.peak.received<650&&now-t.peak.seen<900);
}
export function updateSweepGesture(s,source,pair,stamp,received=stamp){
 const t=s.tracks[source];
 if(!t||!finite(stamp)||!finite(received)||stamp<=t.last||received-stamp>420)return false;
 t.last=stamp;s.lastPacket=Math.max(s.lastPacket,received);
 const p=pair?.length===2?snapshot(pair):[null,null];
 if(p.some(v=>v?.held)){resetSweepGesture(s);return false;}
 // Late results from a second AI model cannot double-trigger a stroke.
 if(stamp<=s.lastCapture+185||received-s.lastStroke<165)return false;
 // A real closed/clapping pair invalidates raised anchors, but unrelated
 // missing joints leave them available briefly for the other model.
 if(whole(p)&&width(p)<.17){clearPeaks(s);t.lastPair=null;return false;}
 for(const candidate of bestPeak(s,source,p,stamp)){
  const r=assess(candidate,p,source,stamp);
  if(r?.reject){clearPeaks(s);break;}
  if(!r)continue;
  s.progress=Math.max(s.progress,r.progress);
  if(r.hit){
   s.count++;s.lastStroke=received;s.lastCapture=stamp;
   s.speed=clamp(4.3+r.strength*2.6,4.5,5.6);s.until=received+850;
   clearPeaks(s);for(const tr of Object.values(s.tracks))tr.lastPair=null;
   return true;
  }
 }
 if(t.peak&&stamp-t.peak.seen>520)t.peak=null;
 t.history=t.history.filter(h=>stamp-h.t<=720);
 if(whole(p)){
  const lifted=t.history.some(h=>liftFrom(h.p,p));
  const raised=raisedSweepPair(p)||p.every(v=>v.space==='camera')&&lifted;
  if(raised){
   const prev=t.peak;
   const other=s.tracks[source==='pose'?'hands':'pose'].peak;
   const corroborated=lifted||elbowPrep(p)||!!(prev&&isNearRaised(prev.p,p))||
    !!(other&&other.space===p[0].space&&Math.abs(stamp-other.seen)<180&&isNearRaised(other.p,p));
   // Follow the lift to its apex, and refresh a held raised pose, but do not
   // overwrite it while the downward sweep has started.
   const higher=prev&&p.every((v,i)=>v.y>=prev.p[i].y-.025)&&avg(p.map(v=>v.y))>avg(prev.p.map(v=>v.y))+.025;
   const steady=prev&&isNearRaised(prev.p,p);
   if(!prev||prev.space!==p[0].space||higher){
    t.peak={p,t:stamp,seen:stamp,received,space:p[0].space,source,confirmed:corroborated||!!prev?.confirmed,evidence:[null,null]};
    s.progress=0;
   }else if(steady){
    prev.confirmed=prev.confirmed||corroborated;prev.seen=stamp;prev.received=received;
    if(p.every((v,i)=>v.y>=prev.p[i].y-.035)){prev.t=stamp;prev.p=p;prev.evidence=[null,null];}
   }
  }
  t.history.push({p,t:stamp});t.lastPair=p;
 }
 return false;
}
export function sweepSpeed(s,now){
 if(now>=s.until||now-s.lastPacket>430||!s.speed)return 0;
 // A recognized swipe is a bounded step even when hands finish off-camera.
 return s.speed*clamp((s.until-now)/125,0,1);
}
