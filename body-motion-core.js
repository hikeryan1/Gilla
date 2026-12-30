// Body-only motion; loss of landmarks never creates a jump or turn.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const good=p=>p&&Number.isFinite(p.x+p.y+(p.z??0))&&Math.min(p.visibility??1,p.presence??1)>.55&&p.x>.015&&p.x<.985&&p.y>.015&&p.y<.985;
const avg=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:((a.z??0)+(b.z??0))/2});
const dead=(v,d)=>Math.sign(v)*Math.max(0,Math.abs(v)-d);
export function createBodyMotion(){return {stamp:-Infinity,seen:-Infinity,base:null,previous:null,crouch:0,jump:-Infinity,lastJump:-Infinity,headSeen:-Infinity,headBase:null,headTarget:[0,0],headOutput:[0,0],headSamples:[],headFiltered:[0,0],headSampleTime:-Infinity,crouchLast:0,headRate:[0,0],jumpBase:null,jumpHistory:[],jumpSeen:-Infinity,jumpReady:false};}
export function resetBodyMotion(s){Object.assign(s,createBodyMotion());}
export function headSignal(p,aspect=4/3){
 const faceGood=q=>q&&Number.isFinite(q.x+q.y+(q.z??0))&&Math.min(q.visibility??1,q.presence??1)>.36&&q.x>0&&q.x<1&&q.y>0&&q.y<1;
 if(!faceGood(p?.[0]))return null;
 const eyesGood=[2,5].every(i=>faceGood(p[i])),earsGood=[7,8].every(i=>faceGood(p[i]));
 if(!eyesGood&&!earsGood)return null;
 const a=eyesGood?p[2]:p[7],b=eyesGood?p[5]:p[8],n=p[0],center=avg(a,b);
 const ex=(b.x-a.x)*aspect,ey=b.y-a.y,width=Math.hypot(ex,ey);
 if(width<.009)return null;
 const sign=ex>=0?1:-1,ux=ex/width*sign,uy=ey/width*sign,vx=-uy,vy=ux;
 const proj=q=>((n.x-q.x)*aspect*ux+(n.y-q.y)*uy);
 let yaw=proj(center)/width;
 if(earsGood){
  const ears=avg(p[7],p[8]),earWidth=Math.hypot((p[7].x-p[8].x)*aspect,p[7].y-p[8].y);
  if(earWidth>.018)yaw=eyesGood?yaw*.42+proj(ears)/earWidth*1.35*.58:proj(ears)/earWidth*1.35;
 }
 let pitch=null;
 if(eyesGood&&[9,10].every(i=>faceGood(p[i]))){
  const mouth=avg(p[9],p[10]),height=(mouth.x-center.x)*aspect*vx+(mouth.y-center.y)*vy;
  if(height>.008)pitch=clamp(((n.x-center.x)*aspect*vx+(n.y-center.y)*vy)/height,-.25,1.4);
 }
 return [clamp(yaw,-1,1),pitch];
}
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)];};
function updateHead(s,head,stamp,now){
 if(!head)return;
 head=[head[0],head[1]??s.headBase?.[1]??0];
 if(!s.headBase||now-s.headSeen>400){
  s.headBase=head;s.headTarget=[0,0];s.headOutput=[0,0];s.headFiltered=[0,0];s.headSamples=[];s.headRate=[0,0];
 }
 const dt=clamp((stamp-s.headSampleTime)/1000,.015,.18);
 s.headSampleTime=stamp;s.headSeen=now;
 const raw=[clamp(dead(head[0]-s.headBase[0],.055)*1.9,-1.05,1.05),clamp(-dead(head[1]-s.headBase[1],.08)*1.4,-.55,.55)];
 s.headSamples.push(raw);if(s.headSamples.length>3)s.headSamples.shift();
 const desired=[0,1].map(i=>s.headSamples.length===3?median(s.headSamples.map(v=>v[i])):raw[i]);
 s.headFiltered=s.headFiltered.map((v,i)=>{
  const delta=desired[i]-v;
  if(Math.abs(delta)<.018)return v;
  const rate=Math.abs(delta)>.15?14:6;
  return v+clamp(delta*(1-Math.exp(-dt*rate)),-dt*2.6,dt*2.6);
 });
 s.headTarget=[...s.headFiltered];
}
// Separate jump path from the crouch and head classifiers. Both ankles and
// the torso must rise together; no airborne event from inferred feet.
function updateAirborne(s,p,stamp,now,aspect){
 const joint=q=>q&&Number.isFinite(q.x+q.y+(q.z??0))&&Math.min(q.visibility??1,q.presence??1)>=.40&&q.x>0&&q.x<1&&q.y>0&&q.y<1;
 if(![11,12,23,24,27,28].every(i=>joint(p?.[i]))){
  if(now-s.jumpSeen>300){s.jumpHistory=[];s.jumpReady=false;s.jumpBase=null;}
  return;
 }
 const sh=avg(p[11],p[12]),hip=avg(p[23],p[24]),feet=[p[27].y,p[28].y];
 const scale=Math.max(.035,Math.hypot((p[11].x-p[12].x)*aspect,p[11].y-p[12].y),Math.abs(hip.y-sh.y)*.7);
 const v={t:stamp,sh:sh.y,hip:hip.y,feet,scale,x:hip.x*aspect};
 if(!s.jumpBase||now-s.jumpSeen>450){s.jumpBase=v;s.jumpHistory=[v];s.jumpReady=true;s.jumpSeen=now;return;}
 const b=s.jumpBase,w=b.scale;
 s.jumpSeen=now;
 const rise=Math.min((b.sh-v.sh)/w,(b.hip-v.hip)/w);
 const f=feet.map((y,i)=>(b.feet[i]-y)/w);
 const balanced=Math.abs(f[0]-f[1])<.18;
 s.jumpHistory=s.jumpHistory.filter(o=>stamp-o.t<=280);
 const velocity=s.jumpHistory.reduce((max,o)=>{
  const dt=(stamp-o.t)/1000;
  if(dt<.018||dt>.28)return max;
  return Math.max(max,Math.min((o.hip-v.hip)/w,(o.sh-v.sh)/w)/dt);
 },0);
 const translation=Math.abs(v.x-b.x)/w,scaleDelta=Math.abs(v.scale/w-1);
 // Evaluate the complete recent rising motion, not just one frame.
 if(s.jumpReady&&now-s.lastJump>580&&balanced&&Math.min(...f)>.115&&rise>.105&&velocity>.48&&translation<.23&&scaleDelta<.20){
  s.jump=now;s.lastJump=now;s.jumpReady=false;
 }
 // Re-arm only once both feet and torso have returned to the grounded range.
 if(Math.abs(rise)<.12&&Math.max(...f.map(Math.abs))<.10){
  s.jumpReady=true;
  const prev=s.jumpHistory.at(-1);
  if(prev&&Math.abs(prev.hip-v.hip)/w<.035&&Math.abs(f[0]-f[1])<.07){
   const blend=.045;s.jumpBase={...b,sh:b.sh+(v.sh-b.sh)*blend,hip:b.hip+(v.hip-b.hip)*blend,feet:b.feet.map((y,i)=>y+(feet[i]-y)*blend),x:b.x+(v.x-b.x)*blend,scale:b.scale+(v.scale-b.scale)*blend};
  }
 }
 // If a user has repositioned and is steady, re-calibrate without a jump.
 if((translation>.23||scaleDelta>.20)&&s.jumpHistory.length>=2){
  const prev=s.jumpHistory.at(-1);
  if(Math.abs(v.hip-prev.hip)/w<.04&&Math.abs(v.x-prev.x)/w<.035&&Math.abs(feet[0]-feet[1])/w<.16){s.jumpBase=v;s.jumpHistory=[];s.jumpReady=true;}
 }
 s.jumpHistory.push(v);
}
export function updateBodyMotion(s,p,stamp,now,aspect=4/3,trackHead=true){
 if(!Number.isFinite(stamp)||stamp<=s.stamp)return;
 const dt=(stamp-s.stamp)/1000;s.stamp=stamp;
 if(trackHead)updateHead(s,headSignal(p,aspect),stamp,now);
 updateAirborne(s,p,stamp,now,aspect);
 if(![11,12,23,24,25,26].every(i=>good(p?.[i])))return;
 const shoulder=avg(p[11],p[12]),hip=avg(p[23],p[24]),knee=avg(p[25],p[26]);
 const feet=[27,28].every(i=>good(p[i]))?[p[27].y,p[28].y]:null;
 const span=Math.max(Math.abs(p[11].x-p[12].x)*aspect,Math.hypot((hip.x-shoulder.x)*aspect,hip.y-shoulder.y)*.7,.035);
 const sample={shoulder:shoulder.y,hip:hip.y,knee:knee.y,feet,span};
 if(!s.base||now-s.seen>700){s.base=sample;s.previous=sample;s.crouch=0;s.seen=now;return;}
 const b=s.base,scale=b.span;
 // Both shoulders and hips must descend; a single raised knee is not a crouch.
 const down=Math.min((shoulder.y-b.shoulder)/scale,(hip.y-b.hip)/scale);
 const compressed=(b.knee-b.hip-(knee.y-hip.y))/scale;
 const depth=clamp((down-.16)*1.65+Math.max(0,compressed-.20)*.36,0,1);
 // Require a clearly lowered torso before moving the view.
 if(depth===0&&s.crouch<.08)s.crouch=0;
 else if(Math.abs(depth-s.crouch)>.045)s.crouch+=(depth-s.crouch)*(1-Math.exp(-clamp(dt,.01,.2)*11));
 if(!b.feet&&feet&&Math.abs(down)<.12)b.feet=feet;
 s.previous=sample;s.seen=now;
}
export function consumeBodyJump(s,now){const ok=now-s.jump<320;s.jump=-Infinity;return ok;}
export function crouchAmount(s,now){return now-s.seen<550?s.crouch:0;}
export function consumeHeadLook(s,now,dt,gain=1){
 if(now-s.headSeen>400)return {yaw:0,pitch:0};
 const f=1-Math.exp(-dt*12),delta=s.headOutput.map((v,i)=>{
  const error=s.headTarget[i]-v;
  return Math.abs(error)<.004?0:clamp(error*f,-dt*1.9,dt*1.9);
 });
 s.headOutput=s.headOutput.map((v,i)=>v+delta[i]);
 return {yaw:delta[0]*clamp(gain,.25,1.7),pitch:delta[1]*clamp(gain,.25,1.7)};
}

// Deflection-based camera steering: small head turns steer continuously;
// returning to neutral stops the view instead of undoing the rotation.
export function consumeHeadSteering(s,now,dt,gain=1){
 if(now-s.headSeen>330){s.headRate=[0,0];return {yaw:0,pitch:0};}
 const g=clamp(gain,.25,2.2),d=clamp(dt,0,.06);
 const desired=s.headTarget.map((v,i)=>clamp(dead(v,i===0?.025:.045)*(i===0?4.5:2.0)*g,i===0?-3:-1.15,i===0?3:1.15));
 s.headRate=s.headRate.map((v,i)=>Math.abs(desired[i])<.005?0:v+(desired[i]-v)*(1-Math.exp(-d*16)));
 return {yaw:s.headRate[0]*d,pitch:s.headRate[1]*d};
}
