// Independent, latest-frame-only lightweight full-body model. Camera stays local.
const VISION='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/';
const MODEL='https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
let model=null;
async function initialize(){
 const {FilesetResolver,PoseLandmarker}=await import(VISION+'vision_bundle.mjs');
 const files=await FilesetResolver.forVisionTasks(VISION+'wasm');
 let lastError;
 for(const delegate of ['GPU','CPU']){
  try{
   model=await PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:MODEL,delegate},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.45,minPosePresenceConfidence:.43,minTrackingConfidence:.45,outputSegmentationMasks:false});
   const c=new OffscreenCanvas(320,240),ctx=c.getContext('2d');ctx.fillStyle='#888';ctx.fillRect(0,0,320,240);const bitmap=c.transferToImageBitmap();
   try{model.detectForVideo(bitmap,1);}finally{bitmap.close();}
   self.postMessage({type:'ready',delegate});return;
  }catch(e){lastError=e;try{model?.close();}catch{}model=null;}
 }
 throw lastError;
}
self.onmessage=async({data:m})=>{
 if(m.type==='init'){try{await initialize();}catch(e){self.postMessage({type:'error',message:String(e?.message||e)});}return;}
 if(m.type!=='frame')return;
 const bitmap=m.bitmap;
 try{
  if(!model)throw Error('Pose model not ready');
  const start=performance.now(),r=model.detectForVideo(bitmap,m.timestamp);
  self.postMessage({type:'result',timestamp:m.timestamp,latency:performance.now()-start,landmarks:r.landmarks?.[0]||[],world:r.worldLandmarks?.[0]||[]});
 }catch(e){self.postMessage({type:'error',message:String(e?.message||e)});}
 finally{bitmap?.close();}
};
