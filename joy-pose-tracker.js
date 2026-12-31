// Independent latest-frame local arm AI. No images are uploaded or saved.
// The AprilTag scanner never waits for model initialization or pose inference.
const VISION='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/';
const MODEL='https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
export function createJoyPoseTracker(video){
 let worker=null,model=null,generation=0,busy=false,last=-Infinity,started=0,loadTimer=null,slow=0,latency=0,sample=null,mode='off',active=false,lastFrame=null;
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 function clearWorker(){clearTimeout(loadTimer);loadTimer=null;worker?.terminate();worker=null;busy=false;}
 function stop(){generation++;active=false;clearWorker();if(model){try{model.close();}catch{}model=null;}sample=null;mode='off';last=-Infinity;latency=0;slow=0;lastFrame=null;}
 async function compatibility(token){
  if(token!==generation||!active)return;
  clearWorker();mode='loading';
  try{
   const {FilesetResolver,PoseLandmarker}=await import(VISION+'vision_bundle.mjs');
   const files=await FilesetResolver.forVisionTasks(VISION+'wasm');
   if(token!==generation||!active)return;
   let candidate=null;
   for(const delegate of ['GPU','CPU']){
    try{candidate=await PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:MODEL,delegate},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.45,minPosePresenceConfidence:.43,minTrackingConfidence:.45,outputSegmentationMasks:false});break;}catch{}
   }
   if(token!==generation||!active){candidate?.close();return;}
   if(!candidate)throw Error('Pose model unavailable');
   model=candidate;mode='compatibility';last=-Infinity;
  }catch{if(token===generation&&active)mode='unavailable';}
 }
 function start(){
  stop();active=true;const token=generation;mode='loading';
  if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap){void compatibility(token);return;}
  try{
   const w=new Worker(new URL('./pose-worker.js?v=0.8.3',import.meta.url));worker=w;
   const fail=()=>{if(worker===w&&token===generation&&active)void compatibility(token);};
   loadTimer=setTimeout(fail,65000);
   w.onmessage=({data:m})=>{
    if(worker!==w||token!==generation||!active)return;
    if(m.type==='ready'){clearTimeout(loadTimer);mode='worker';busy=false;latency=m.benchmarkMs||0;}
    if(m.type==='result'){busy=false;latency=m.latency||0;if(performance.now()-m.timestamp<400)sample=m;}
    if(m.type==='error')fail();
   };
   w.onerror=fail;w.postMessage({type:'init'});
  }catch{void compatibility(token);}
 }
 function tick(now,frameKey=null,compatibilityAllowed=false){
  if(!active||!video.videoWidth||video.readyState<2||document.hidden)return;
  const token=generation;
  if(mode==='worker'&&worker){
   if(busy&&now-started>3200){void compatibility(token);return;}
   if(busy||now-last<Math.max(33,latency*.98)||frameKey!==null&&frameKey===lastFrame)return;
   lastFrame=frameKey;
   const w=worker;busy=true;started=last=now;
   // Snapshot onto a small canvas so Safari does not need to copy a full
   // 1280px video frame. Native aspect ratio and landmark coordinates agree.
   const width=Math.min(latency>85?384:480,video.videoWidth),height=Math.max(1,Math.round(width*video.videoHeight/video.videoWidth));
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
   try{ctx.drawImage(video,0,0,width,height);}catch{busy=false;return;}
   createImageBitmap(canvas).then(bitmap=>{
    if(token!==generation||w!==worker||!active){bitmap.close();return;}
    try{w.postMessage({type:'frame',timestamp:now,bitmap},[bitmap]);}catch{bitmap.close();void compatibility(token);}
   }).catch(()=>{if(w===worker&&token===generation)void compatibility(token);});
  }else if(compatibilityAllowed&&mode==='compatibility'&&model&&now-last>=Math.max(95,latency*2.7)){
   // Legacy Safari fallback is deliberately low-frequency. Disable it if
   // repeated inference stalls the game; controller-only tracking stays on.
   last=now;
   try{const width=Math.min(384,video.videoWidth),height=Math.max(1,Math.round(width*video.videoHeight/video.videoWidth));
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}ctx.drawImage(video,0,0,width,height);
    const begin=performance.now(),r=model.detectForVideo(canvas,now);latency=performance.now()-begin;sample={timestamp:now,landmarks:r.landmarks?.[0]||[],world:r.worldLandmarks?.[0]||[]};
    slow=latency>180?slow+1:Math.max(0,slow-1);
    if(slow>=3){model.close();model=null;sample=null;mode='slow';}
   }catch{try{model.close();}catch{}model=null;sample=null;mode='unavailable';}
  }
 }
 return {start,stop,tick,get sample(){return sample;},get mode(){return mode;},get latency(){return latency;}};
}
