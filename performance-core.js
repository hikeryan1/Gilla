// Conservative render budget independent from tracking and game simulation.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function createRenderBudget(width,height,dpr=1){
 const base=Math.min(dpr,1,Math.sqrt(850000/Math.max(1,width*height)));
 return {base:clamp(base,.55,1),scale:clamp(base,.55,1),ms:16.7,count:0,lastChange:-Infinity,slow:0,fast:0};
}
export function stepRenderBudget(s,dtMs,now){
 if(!Number.isFinite(dtMs)||dtMs<=0)return false;
 s.ms=s.ms*.91+Math.min(100,dtMs)*.09;s.count++;
 if(s.ms>25){s.slow++;s.fast=0;}else if(s.ms<19){s.fast++;s.slow=0;}else{s.slow=0;s.fast=0;}
 if(now-s.lastChange<1100)return false;
 let next=s.scale;
 if(s.slow>=20)next=Math.max(.50,s.scale-.10);
 else if(s.fast>=150)next=Math.min(s.base,s.scale+.05);
 if(Math.abs(next-s.scale)<.001)return false;
 s.scale=next;s.lastChange=now;s.slow=s.fast=0;return true;
}
export function inferenceLimit(kind,distant,latency=0){
 if(kind==='hand'){
  if(latency>145)return distant?640:480;
  if(latency>85)return distant?768:560;
  if(latency>60)return distant?896:640;
  return distant?960:720;
 }
 const normal=distant?800:640;
 return latency>155?Math.max(520,Math.round(normal*.75)):latency>100?Math.max(560,Math.round(normal*.88)):normal;
}
