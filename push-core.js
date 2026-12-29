// Two-hand front-to-back motion. All samples are locally estimated AI landmarks.
// Positive depth is toward the player's torso (away from the front camera).
import {clamp} from './tracking-core.js?v=0.4.2';
const finite=Number.isFinite;
const width=p=>Math.abs(p[1].x-p[0].x);
const usable=p=>p&&finite(p.x+p.y+p.depth)&&!p.held&&!p.circle;
export function createPushGesture(){return {source:null,history:[],last:-Infinity,received:-Infinity,speed:0,until:-Infinity,stage:'ready',back:null,count:0,progress:0};}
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
// Independent pose and hand-size tracks can recognize the same stroke. The
// player uses their maximum speed, never the sum. No upward/circular prep.
export function updatePushGesture(s,source,pair,stamp,received=stamp){
 if(!finite(stamp)||!finite(received)||source===s.source&&stamp<=s.last)return false;
 if(received-stamp>480||pair?.some(p=>p?.held||p?.circle)){cancelPushGesture(s);return false;}
 if(!pair||pair.length!==2||!pair.every(usable)){
  s.history=[];s.progress=0;
  if(received-s.received>360)cancelPushGesture(s);
  return false;
 }
 if(s.source!==source||stamp-s.last>550){cancelPushGesture(s);s.source=source;}
 s.last=stamp;s.received=received;
 const p=pair.map(v=>({...v})),w=width(p),hand=source.startsWith('hands');
 const min=hand?.055:.065,mean=hand?.095:.115;
 // Reject hands close together, crossed or overlapping. Allow normal perspective
 // narrowing as both arms retract, but not an inward clap-like sweep.
 if(w<.15){s.history=[];s.progress=0;return false;}
 if(s.stage==='return'){
  const back=s.back;
  if(!back){s.stage='ready';}
  else{
   for(let i=0;i<2;i++)back[i]=Math.max(back[i],p[i].depth);
   if(p.every((v,i)=>back[i]-v.depth>(hand?.075:.10))){
    s.stage='ready';s.back=null;s.history=[{p,t:stamp}];s.progress=0;
   }
   return false;
  }
 }
 s.history=s.history.filter(h=>stamp-h.t<=720);s.progress=0;
 for(const h of s.history){
  const elapsed=stamp-h.t,oldW=width(h.p);
  if(elapsed<32||w<Math.max(.15,oldW*.57)||Math.sign(p[0].x-p[1].x)!==Math.sign(h.p[0].x-h.p[1].x))continue;
  const d=p.map((v,i)=>v.depth-h.p[i].depth),avg=(d[0]+d[1])*.5;
  if(Math.min(...d)<min*.55||Math.max(...d)>Math.min(...d)*3.5+.04)continue;
  // Depth must dominate a vertical-only sweep. Sideways drag and squat-like
  // body movement cannot become a stroke just from jitter in the depth estimate.
  const lateral=Math.max(...p.map((v,i)=>Math.abs(v.x-h.p[i].x))),vertical=Math.max(...p.map((v,i)=>Math.abs(v.y-h.p[i].y)));
  if(lateral>Math.max(.40,avg*3.2)||vertical>Math.max(.44,avg*4.0))continue;
  const bent=!hand&&p.every((v,i)=>finite(v.bend)&&finite(h.p[i].bend)&&v.bend-h.p[i].bend>.10);
  const gate=bent?.82:1;
  s.progress=Math.max(s.progress,clamp(Math.min(Math.min(...d)/(min*gate),avg/(mean*gate)),0,1));
  if(Math.min(...d)<min*gate||avg<mean*gate)continue;
  s.count++;s.speed=clamp(3.8+avg*3.5,4.0,5.6);s.until=received+820;
  s.stage='return';s.back=p.map(v=>v.depth);s.history=[];s.progress=1;return true;
 }
 s.history.push({p,t:stamp});return false;
}
export function pushSpeed(s,now){
 if(now-s.received>360||now>=s.until||!s.speed)return 0;
 return s.speed*Math.min(clamp((s.until-now)/140,0,1),clamp((360-(now-s.received))/95,0,1));
}
