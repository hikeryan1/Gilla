// Transport only numeric pose/hand landmarks, never video or audio.
export const PROTOCOL=1;
export const PREFIX='gilla-motion-v2-';
export const FULL={x:0,y:0,w:1,h:1};
const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function roomCode(random=crypto){
 const b=random.getRandomValues(new Uint8Array(6));return Array.from(b,n=>ALPHABET[n&31]).join('');
}
export function normalizeCode(s){return String(s??'').toUpperCase().replace(/[\s-]/g,'');}
export function validCode(s){return /^[A-HJ-NP-Z2-9]{6}$/.test(normalizeCode(s));}
export function roomId(s){if(!validCode(s))throw Error('Enter the 6-character room code.');return PREFIX+normalizeCode(s);}
const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const q=v=>Math.round(v*10000)/10000;
function packPoints(points,n){
 if(!Array.isArray(points)||points.length!==n)return null;
 const result=[];
 for(const p of points){
  if(!p||![p.x,p.y,p.z].every(v=>num(v,-20,20)))return null;
  result.push([q(p.x),q(p.y),q(p.z),q(num(p.visibility,0,1)?p.visibility:1),q(num(p.presence,0,1)?p.presence:1)]);
 }
 return result;
}
function unpackPoints(points,n){
 if(!Array.isArray(points)||points.length!==n)return null;
 if(points.some(p=>!Array.isArray(p)||p.length!==5||!p.slice(0,3).every(v=>num(v,-20,20))||!p.slice(3).every(v=>num(v,0,1))))return null;
 return points.map(([x,y,z,visibility,presence])=>({x,y,z,visibility,presence}));
}
export function packet(kind,result,seq,width,height,now=performance.now()){
 const m={v:PROTOCOL,t:kind,seq,w:width,h:height,age:Math.round(Math.max(0,now-result.timestamp)),capture:Math.round(result.timestamp*100)/100};
 if(kind==='hand'){
  m.hands=(result.multiHandLandmarks||[]).slice(0,2).map((p,i)=>{
   const l=result.multiHandedness?.[i];return {p:packPoints(p,21),world:packPoints(result.multiHandWorldLandmarks?.[i],21),label:l?.label==='Left'?'Left':l?.label==='Right'?'Right':'',score:num(l?.score,0,1)?l.score:0};
  }).filter(h=>h.p);
 }else if(kind==='pose'){
  m.pose=packPoints(result.landmarks,33);m.world=packPoints(result.world,33);
 }
 return m;
}
export function decode(m,last={},now=performance.now()){
 if(!m||m.v!==PROTOCOL||!['hand','pose'].includes(m.t)||!Number.isSafeInteger(m.seq)||m.seq<1||m.seq<=(last[m.t]??0)||!Number.isInteger(m.w)||!Number.isInteger(m.h)||!num(m.w,1,4096)||!num(m.h,1,4096)||!num(m.age,0,450))return null;
 const base={type:m.t,width:m.w,height:m.h,timestamp:now-m.age,latency:m.age};
 if(m.t==='hand'){
  if(!Array.isArray(m.hands)||m.hands.length>2)return null;
  const palms=m.hands.map(x=>x&&unpackPoints(x.p,21));if(palms.some(x=>!x))return null;
  Object.assign(base,{multiHandLandmarks:palms,multiHandWorldLandmarks:m.hands.map(x=>unpackPoints(x.world,21)||[]),multiHandedness:m.hands.map(x=>({label:['Left','Right'].includes(x.label)?x.label:'',score:num(x.score,0,1)?x.score:0}))});
 }else{
  const p=m.pose===null?[]:unpackPoints(m.pose,33);if(!p)return null;
  Object.assign(base,{landmarks:p,world:unpackPoints(m.world,33)||[]});
 }
 // Arrival-time jitter used to distort the measured speed of consecutive
 // hand strokes. Preserve the phone's own capture clock when available.
 if(num(m.capture,0,1e10)){
  const offset=now-m.age-m.capture;
  const prior=last.clockOffset;
  // The lowest observed clock offset excludes most transient network delay.
  const clock=prior===undefined?offset:Math.min(prior+.02,offset);
  const estimate=m.capture+clock,previous=last[m.t+'Stamp'];
  base.timestamp=Math.min(now-m.age,estimate);
  if(Number.isFinite(previous)&&base.timestamp<=previous)base.timestamp=Math.min(now,previous+.01);
  base.latency=Math.round(Math.max(0,now-base.timestamp));
  last.clockOffset=clock;last[m.t+'Stamp']=base.timestamp;
 }
 last[m.t]=m.seq;return base;
}
