// Body-only motion; loss of landmarks never creates a jump or turn.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const good=p=>p&&Number.isFinite(p.x+p.y+(p.z??0))&&Math.min(p.visibility??1,p.presence??1)>.55&&p.x>.015&&p.x<.985&&p.y>.015&&p.y<.985;
const avg=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:((a.z??0)+(b.z??0))/2});
const dead=(v,d)=>Math.sign(v)*Math.max(0,Math.abs(v)-d);
export function createBodyMotion(){return {stamp:-Infinity,seen:-Infinity,base:null,previous:null,crouch:0,jump:-Infinity,lastJump:-Infinity,headSeen:-Infinity,headBase:null,headTarget:[0,0],headOutput:[0,0]};}
export function resetBodyMotion(s){Object.assign(s,createBodyMotion());}
export function headSignal(p,aspect=4/3){
 if(![0,2,5,9,10].every(i=>good(p?.[i])))return null;
 const n=p[0],eyes=avg(p[2],p[5]),mouth=avg(p[9],p[10]);
 const width=Math.hypot((p[2].x-p[5].x)*aspect,p[2].y-p[5].y);
 if(width<.012)return null;
 const height=Math.hypot((mouth.x-eyes.x)*aspect,mouth.y-eyes.y);
 if(height<.009)return null;
 return [clamp((n.x-eyes.x)*aspect/width,-1.4,1.4),clamp((n.y-eyes.y)/height,-.5,1.7)];
}
export function updateBodyMotion(s,p,stamp,now,aspect=4/3){
 if(!Number.isFinite(stamp)||stamp<=s.stamp)return;
 const dt=(stamp-s.stamp)/1000;s.stamp=stamp;
 const head=headSignal(p,aspect);
 if(head){
  if(!s.headBase||now-s.headSeen>400){s.headBase=head;s.headTarget=[0,0];s.headOutput=[0,0];}
  s.headSeen=now;
  s.headTarget=[clamp(dead(head[0]-s.headBase[0],.045)*1.45,-1.15,1.15),clamp(-dead(head[1]-s.headBase[1],.045)*1.7,-.7,.7)];
 }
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
 s.crouch=clamp((down-.10)*1.7+Math.max(0,compressed-.12)*.45,0,1);
 // Actual airborne detection requires two visible ankles above their calibrated floor.
 // No inferred jumping from arms, cropped feet, or quick rises from a crouch.
 const prev=s.previous;
 if(feet&&b.feet&&prev?.feet&&dt>.008&&dt<.3&&now-s.lastJump>850){
  const rise=Math.min((b.hip-hip.y)/scale,(b.shoulder-shoulder.y)/scale);
  const feetRise=Math.min(...feet.map((y,i)=>(b.feet[i]-y)/scale));
  const velocity=(prev.hip-hip.y)/scale/dt;
  if(rise>.15&&feetRise>.18&&velocity>.65){s.jump=now;s.lastJump=now;}
 }
 if(!b.feet&&feet&&Math.abs(down)<.12)b.feet=feet;
 s.previous=sample;s.seen=now;
}
export function consumeBodyJump(s,now){const ok=now-s.jump<220;s.jump=-Infinity;return ok;}
export function crouchAmount(s,now){return now-s.seen<350?s.crouch:0;}
export function consumeHeadLook(s,now,dt,gain=1){
 if(now-s.headSeen>400)return {yaw:0,pitch:0};
 const f=1-Math.exp(-dt*24),delta=s.headOutput.map((v,i)=>(s.headTarget[i]-v)*f);
 s.headOutput=s.headOutput.map((v,i)=>v+delta[i]);
 return {yaw:delta[0]*gain,pitch:delta[1]*gain};
}
