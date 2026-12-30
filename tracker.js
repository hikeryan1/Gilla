import {openLink} from './pair-link.js?v=0.5.1';
import {visibleLegJoints} from './leg-core.js?v=0.5.1';
import {packet,normalizeCode,validCode,PROTOCOL} from './pair-core.js?v=0.5.1';
const $=id=>document.getElementById(id),video=$('video');
const VISION='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/';
const ASSETS='https://storage.googleapis.com/mediapipe-models/';
const HANDS='https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.4675469240/';
let link=null,stream=null,version=0,running=false,starting=false,wake=null,heartbeat=null,lastFrame=-1,lastStats=0,mainBusy=false,vision=null;
const engines=['hand','pose'].map(kind=>({kind,worker:null,model:null,legacy:false,state:'off',busy:false,since:0,due:0,seq:0,count:0,rate:0,last:0,timer:null}));
const status=s=>$('status').textContent=s;
const active=token=>running&&token===version;
function controls(){const busy=!!link;$('connect').disabled=busy;$('code').disabled=busy;$('start').disabled=!link?.connected||running||starting;$('stop').disabled=!busy;}
const code=new URL(location.href).searchParams.get('code');if(validCode(code))$('code').value=normalizeCode(code);
function closeEngine(e){clearTimeout(e.timer);e.worker?.terminate();e.worker=null;try{Promise.resolve(e.model?.close()).catch(()=>{});}catch{}e.model=null;e.legacy=false;e.busy=false;e.state='off';e.count=e.rate=e.last=e.seq=e.legs=0;e.due=0;}
function stopCapture(){
 ++version;running=starting=false;mainBusy=false;for(const e of engines)closeEngine(e);
 stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;video.hidden=true;
 clearInterval(heartbeat);heartbeat=null;wake?.release().catch(()=>{});wake=null;
 $('stats').textContent='Camera off';controls();
}
function disconnect(message='Disconnected. Enter a room code to reconnect.'){
 if(link?.connected)link.send({v:PROTOCOL,t:'stop'});const old=link;link=null;old?.close();stopCapture();status(message);controls();
}
$('connect').onclick=()=>{
 const c=normalizeCode($('code').value);if(!validCode(c)){status('Check the 12-character code displayed on the iPad.');return;}
 let session;
 session=openLink({code:c,onState:(state,message)=>{
  if(link!==session)return;
  if(state==='error'){disconnect(message);return;}
  status(state==='connected'?'Connected! Tap Start camera tracking.':message);controls();
 }});
 link=session;controls();void session.start();
};
$('stop').onclick=()=>disconnect();
async function requestWake(){try{if(running&&document.visibilityState==='visible'&&navigator.wakeLock&&!wake){const w=await navigator.wakeLock.request('screen');if(!running){await w.release();return;}wake=w;w.addEventListener('release',()=>{if(wake===w)wake=null;});}}catch{}}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&running){disconnect('Tracker paused because this page was hidden. Pair again to resume.');}else void requestWake();});
addEventListener('pagehide',()=>disconnect());
function sendResult(e,r,token){
 if(!active(token))return;
 if(e.kind==='pose')e.legs=visibleLegJoints(r.landmarks);
 e.count=e.kind==='hand'?(r.multiHandLandmarks?.length||0):(r.landmarks?.filter(p=>(p.visibility??1)>.4).length||0);
 const now=performance.now();if(e.last){const hz=1000/Math.max(1,now-e.last);e.rate=e.rate?e.rate*.8+hz*.2:hz;}e.last=now;
 link?.send(packet(e.kind,r,++e.seq,video.videoWidth,video.videoHeight,now));
}
function stats(){
 $('stats').textContent=engines.map(e=>e.kind==='hand'?'Hands '+e.count+'/2 · '+e.state+(e.rate?' · '+Math.round(e.rate)+' Hz':''):'Body '+e.count+'/33 · '+e.state+(e.rate?' · '+Math.round(e.rate)+' Hz':'')).join(' | ');
 const pose=engines.find(e=>e.kind==='pose');
 if(pose.state==='worker'||pose.state==='compatible'){const n=performance.now()-pose.last<400?(pose.legs||0):0;$('stats').textContent+=' | Legs '+n+'/6';status(n===6?'Full leg tracking · ready for walking calibration on iPad.':'Keep both hips, knees and ankles visible. Hands alone cannot walk.');}
 else if(engines.some(e=>e.state==='worker'||e.state==='compatible'))status('Body model is not ready yet. Walking requires leg tracking.');
 else if(engines.every(e=>e.state==='unavailable'))status('Both tracking models failed to load. Check internet access and reconnect.');
 else status('Loading hand and full-body AI…');
}
function loadLegacy(){
 if(window.Hands)return Promise.resolve();
 return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=HANDS+'hands.js';const timer=setTimeout(()=>{s.remove();reject(Error('Hand model download timed out'));},20000);s.onload=()=>{clearTimeout(timer);window.Hands?resolve():reject(Error('Hands unavailable'));};s.onerror=()=>{clearTimeout(timer);reject(Error('Hands download failed'));};document.head.append(s);});
}
async function fallback(e,token){
 if(!active(token)||e.state==='fallback'||e.state==='compatible'||e.state==='unavailable')return;
 clearTimeout(e.timer);e.worker?.terminate();e.worker=null;e.busy=false;e.state='fallback';let instance=null;
 try{
  if(e.kind==='hand'){
   // Legacy MediaPipe remains a useful Safari fallback.
   await loadLegacy();if(!active(token))return;
   instance=new window.Hands({locateFile:f=>HANDS+f});
   instance.setOptions({selfieMode:false,maxNumHands:2,modelComplexity:0,minDetectionConfidence:.38,minTrackingConfidence:.42});
   instance.onResults(r=>sendResult(e,{...r,timestamp:e.since},token));await instance.initialize();
   e.legacy=true;
  }else{
   vision=vision||import(VISION+'vision_bundle.mjs').catch(err=>{vision=null;throw err;});
   const {FilesetResolver,PoseLandmarker}=await vision;
   const files=await FilesetResolver.forVisionTasks(VISION+'wasm');
   for(const delegate of ['GPU','CPU']){
    if(!active(token))return;
    try{instance=await PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:ASSETS+'pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',delegate},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.45,minPosePresenceConfidence:.43,minTrackingConfidence:.45,outputSegmentationMasks:false});break;}catch(err){console.warn(err);}
   }
   if(!instance)throw Error('Pose model unavailable');
  }
  if(!active(token)){instance?.close();return;}
  e.model=instance;e.state='compatible';
 }catch(err){try{instance?.close();}catch{}if(active(token)){e.state='unavailable';console.warn(e.kind,err);}}
}
function startEngine(e,token){
 e.state='loading';
 if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap){void fallback(e,token);return;}
 try{
  const w=new Worker(new URL('./'+e.kind+'-worker.js?v=0.5.1',import.meta.url));e.worker=w;
  const fail=()=>{if(active(token)&&e.worker===w)void fallback(e,token);};
  e.timer=setTimeout(fail,60000);
  w.onerror=fail;w.onmessage=({data:m})=>{
   if(!active(token)||e.worker!==w)return;
   if(m.type==='ready'){clearTimeout(e.timer);if(e.kind==='hand'&&m.benchmarkMs>200){fail();return;}e.state='worker';e.busy=false;}
   else if(m.type==='result'){e.busy=false;sendResult(e,m,token);}
   else if(m.type==='error')fail();
  };w.postMessage({type:'init'});
 }catch{void fallback(e,token);}
}
function scanWorker(e,now,token){
 if(e.state!=='worker')return;
 if(e.busy){if(now-e.since>5000)void fallback(e,token);return;}
 if(now<e.due)return;
 const w=e.worker;e.busy=true;e.since=now;e.due=now+(e.kind==='hand'?45:45);
 const width=Math.min(video.videoWidth,e.kind==='hand'?960:768),height=Math.max(1,Math.round(video.videoHeight*width/video.videoWidth));
 createImageBitmap(video,{resizeWidth:width,resizeHeight:height,resizeQuality:'low'}).catch(()=>createImageBitmap(video)).then(bitmap=>{
  if(!active(token)||e.worker!==w){bitmap.close();return;}
  try{w.postMessage({type:'frame',bitmap,timestamp:now,sequence:e.seq+1},[bitmap]);}catch(err){bitmap.close();throw err;}
 }).catch(()=>{if(active(token)&&e.worker===w)void fallback(e,token);});
}
async function scanMain(e,now,token){
 mainBusy=true;e.busy=true;e.since=now;e.due=now+(e.kind==='hand'?65:90);
 try{
  if(e.legacy)await e.model.send({image:video});
  else{const r=e.model.detectForVideo(video,now);sendResult(e,{timestamp:now,landmarks:r.landmarks?.[0]||[],world:r.worldLandmarks?.[0]||[]},token);}
 }catch(err){if(active(token)){e.state='unavailable';console.warn(e.kind,err);}}
 finally{if(active(token)){e.busy=false;mainBusy=false;}}
}
function loop(token){
 if(!active(token))return;
 const now=performance.now();
 if(video.readyState>=2&&video.currentTime!==lastFrame){
  lastFrame=video.currentTime;
  for(const e of engines)scanWorker(e,now,token);
  if(!mainBusy){
   const e=engines.filter(e=>e.state==='compatible'&&now>=e.due).sort((a,b)=>a.due-b.due)[0];
   if(e)void scanMain(e,now,token);
  }
 }
 if(now-lastStats>350){stats();lastStats=now;}
 if(video.requestVideoFrameCallback)video.requestVideoFrameCallback(()=>loop(token));else requestAnimationFrame(()=>loop(token));
}
$('start').onclick=async()=>{
 if(!link?.connected||running||starting)return;starting=true;const token=++version;controls();status('Requesting camera permission…');
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera access needs HTTPS and permission.');
  const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'user'},width:{ideal:1280},height:{ideal:960},frameRate:{ideal:30,max:60}}});
  if(token!==version||!link?.connected){s.getTracks().forEach(t=>t.stop());return;}
  stream=s;const track=s.getVideoTracks()[0];
  try{const z=track.getCapabilities?.().zoom;if(z&&Number.isFinite(z.min))await track.applyConstraints({advanced:[{zoom:z.min}]});}catch{}
  if(token!==version)return;
  video.srcObject=s;video.hidden=false;await video.play();if(token!==version)return;
  running=true;starting=false;controls();lastFrame=-1;lastStats=0;
  track.onended=()=>{if(active(token))disconnect('Camera ended. Pair again to restart.');};
  link.send({v:PROTOCOL,t:'camera',w:video.videoWidth,h:video.videoHeight});
  heartbeat=setInterval(()=>{if(active(token))link?.send({v:PROTOCOL,t:'heartbeat'});},1000);
  for(const e of engines)startEngine(e,token);void requestWake();loop(token);
 }catch(err){if(token===version){stopCapture();status(err.name==='NotAllowedError'?'Camera permission denied. Allow it and retry.':err.message||'Camera failed.');}}
};
controls();
