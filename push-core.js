// Two-hand front-to-back motion. All samples are locally estimated AI landmarks.
// Positive depth is toward the player's torso (away from the front camera).
import {clamp} from './tracking-core.js?v=0.5.6';
const finite=Number.isFinite;
const width=p=>Math.abs(p[1].x-p[0].x);
const usable=p=>p&&finite(p.x+p.y+p.depth)&&!p.held&&!p.circle;
export function createPushGesture(){return {source:null,history:[],last:-Infinity,received:-Infinity,speed:0,until:-Infinity,stage:'reach',peak:null,candidate:null,count:0,progress:0};}
export function cancelPushGesture(s){const count=s.count;Object.assign(s,createPushGesture(),{count});}
export function handPushSample(wrist,size,frame,aspect,flags={}){
 if(!wrist||!finite(wrist.x+wrist.y+size)||size<.003)return null;
 const span=Math.max(.09,frame?.span??.40);
 // Palm size decreases as the hand retracts. Normalizing by torso span removes
 // most changes caused by leaning toward/away from the camera.
 return {x:((frame?.center.x??.5)-wrist.x)*aspect*.74/span,y:((frame?.center.y??.5)-wrist.y)*.74/span,depth:-Math.log(size/(frame?span:1)),...flags};
}
export function posePushSample(frame,wrist,shoulder,elbow,worldWrist,worldShoulder,worldElbow,flags={}){
 if(!frame||!wrist||!shoulder||!finite(wrist.x+wrist.y+wrist.z+shoulder.z))return null;
 const scale=.74/Math.max(.09,frame.span),imageDepth=(wrist.z-shoulder.z)*scale*frame.aspect;
 const worldOK=[worldWrist,worldShoulder].every(p=>p&&finite(p.x+p.y+p.z));
 const metricScale=.74/Math.max(.22,frame.metricWidth||.38);
 const metricDepth=worldOK?(worldWrist.z-worldShoulder.z)*metricScale:null;
 // Use the body model's two independent depth estimates, without clipping to
 // the virtual arm's visual range. Elbow bend is optional corroboration.
 const depth=worldOK?metricDepth*.72+imageDepth*.28:imageDepth;
 let bend=null;
 const a=worldShoulder,b=worldElbow,c=worldWrist;
 if(worldOK&&b&&finite(b.x+b.y+b.z)){
  const u=[a.x-b.x,a.y-b.y,a.z-b.z],v=[c.x-b.x,c.y-b.y,c.z-b.z],len=Math.hypot(...u)*Math.hypot(...v);
  if(len>.008)bend=1+clamp(u.reduce((sum,n,i)=>sum+n*v[i],0)/len,-1,1);
 }
 return {x:(frame.center.x-wrist.x)*frame.aspect*scale,y:(frame.center.y-wrist.y)*scale,depth,bend,metric:worldOK,...flags};
}
// An intentional stroke must have two phases: forward reach, then synchronized
// backward return. A single depth jump or an initially extended hand never walks.
function compatible(a,b,amount,hand){
 const aw=width(a),bw=width(b);
 if(aw<.17||bw<Math.max(.17,aw*.60)||bw>aw*1.65||
    Math.sign(a[0].x-a[1].x)!==Math.sign(b[0].x-b[1].x))return false;
 const lateral=Math.max(...b.map((p,i)=>Math.abs(p.x-a[i].x)));
 const vertical=Math.max(...b.map((p,i)=>Math.abs(p.y-a[i].y)));
 if(lateral>Math.max(.23,amount*1.6)||vertical>Math.max(.26,amount*1.6))return false;
 // A rotating palm can look smaller without moving away from the camera.
 if(hand&&b.some((p,i)=>finite(p.projection)&&finite(a[i].projection)&&Math.abs(p.projection-a[i].projection)>.15))return false;
 return true;
}
const average=d=>(d[0]+d[1])*.5;
const symmetric=(d,min,mean)=>Math.min(...d)>=min&&average(d)>=mean&&Math.max(...d)<=Math.min(...d)*2.7+.04;
function phaseReset(s){s.history=[];s.peak=null;s.candidate=null;s.stage='reach';s.progress=0;}
export function posePushAvailable(lastSeen,now){return finite(lastSeen)&&now-lastSeen<400;}
export function updatePushGesture(s,source,pair,stamp,received=stamp){
 if(!finite(stamp)||!finite(received)||source===s.source&&stamp<=s.last)return false;
 if(received-stamp>440||pair?.some(p=>p?.held||p?.circle)){cancelPushGesture(s);return false;}
 if(!pair||pair.length!==2||!pair.every(usable)){
  // Missing landmarks destroy gesture history, so reacquisition cannot
  // manufacture a reach/return from a different hand identity or depth.
  if(received-s.received>240)cancelPushGesture(s);
  else phaseReset(s);
  return false;
 }
 if(s.source!==source||stamp-s.last>450){cancelPushGesture(s);s.source=source;}
 s.last=stamp;s.received=received;
 const p=pair.map(v=>({...v})),w=width(p),hand=source.startsWith('hands'),noTorso=source==='hands-camera';
 const reachMin=noTorso?.11:hand?.085:.095,reachMean=noTorso?.15:hand?.12:.14;
 const backMin=noTorso?.11:hand?.085:.10,backMean=noTorso?.16:hand?.125:.15;
 if(w<.17){phaseReset(s);s.speed=0;s.until=-Infinity;return false;}
 if(s.stage==='armed'){
  const h=s.peak;
  if(!h||stamp-h.t>1400){phaseReset(s);s.history=[{p,t:stamp}];return false;}
  const d=p.map((v,i)=>v.depth-h.p[i].depth),avg=average(d);
  if(!compatible(h.p,p,Math.abs(avg),hand)){
   phaseReset(s);s.speed=0;s.until=-Infinity;return false;
  }
  // Follow the most extended actual pair, keeping a real sampled baseline.
  if(avg<-.018&&Math.max(...d)<.035){
   s.peak={p,t:stamp};s.candidate=null;s.progress=0;return false;
  }
  const bent=!hand&&p.every((v,i)=>finite(v.bend)&&finite(h.p[i].bend)&&v.bend-h.p[i].bend>.10);
  const gate=bent?.88:1;
  s.progress=clamp(Math.min(Math.min(...d)/(backMin*gate),avg/(backMean*gate)),0,1);
  const qualifies=stamp-h.t>=45&&symmetric(d,backMin*gate,backMean*gate);
  if(!qualifies){s.candidate=null;return false;}
  if(!s.candidate){s.candidate={t:stamp,d};return false;}
  // Confirm on a distinct observation, not repeated animation frames. A brief
  // hold at the end of a real stroke is valid, but a one-frame spike is not.
  if(stamp-s.candidate.t<24)return false;
  if(Math.min(...d.map((v,i)=>v-s.candidate.d[i]))<-.045){s.candidate=null;return false;}
  s.count++;s.speed=clamp(4.0+avg*3.5,4.2,5.6);s.until=received+690;
  phaseReset(s);s.history=[{p,t:stamp}];return true;
 }
 // A forward reach never moves the player. It only arms one subsequent push.
 s.history=s.history.filter(h=>stamp-h.t<=750);s.progress=0;
 for(const h of s.history){
  if(stamp-h.t<45)continue;
  const d=p.map((v,i)=>h.p[i].depth-v.depth),avg=average(d);
  if(!compatible(h.p,p,Math.abs(avg),hand)||!symmetric(d,reachMin,reachMean))continue;
  // The reach itself needs corroboration too: either a preceding partial
  // reach or a second frame at extension. A single forward-depth glitch
  // followed by normal hands otherwise looks like a complete walking cycle.
  const corroborated=s.history.some(q=>{
   if(q.t-h.t<20||stamp-q.t<24) return false;
   const qd=q.p.map((v,i)=>h.p[i].depth-v.depth);
   return symmetric(qd,reachMin*.43,reachMean*.43)&&compatible(h.p,q.p,Math.abs(average(qd)),hand);
  });
  if(!corroborated)continue;
  s.stage='armed';s.peak={p,t:stamp};s.history=[];return false;
 }
 s.history.push({p,t:stamp});return false;
}
export function pushSpeed(s,now){
 if(now-s.received>240||now>=s.until||!s.speed)return 0;
 return s.speed*Math.min(clamp((s.until-now)/120,0,1),clamp((240-(now-s.received))/75,0,1));
}
