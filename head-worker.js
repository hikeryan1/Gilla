// Independent dense face tracker. Only landmark estimates are returned.
const VISION='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/';
const MODEL='https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
let model=null;
async function init(){
 const {FilesetResolver,FaceLandmarker}=await import(VISION+'vision_bundle.mjs');
 const files=await FilesetResolver.forVisionTasks(VISION+'wasm');
 let err;
 for(const delegate of ['GPU','CPU']){
  let instance;
  try{
   instance=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:MODEL,delegate},runningMode:'VIDEO',numFaces:1,minFaceDetectionConfidence:.40,minFacePresenceConfidence:.40,minTrackingConfidence:.40,outputFaceBlendshapes:false,outputFacialTransformationMatrixes:true});
   const canvas=new OffscreenCanvas(320,240);const bitmap=canvas.transferToImageBitmap();
   try{instance.detectForVideo(bitmap,1);const start=performance.now();instance.detectForVideo(bitmap,2);self.postMessage({type:'ready',delegate,benchmarkMs:performance.now()-start});}finally{bitmap.close();}
   model=instance;return;
  }catch(e){err=e;try{instance?.close();}catch{}}
 }
 throw err||Error('Face tracker unavailable');
}
self.onmessage=async({data:m})=>{
 if(m.type==='init'){try{await init();}catch(e){self.postMessage({type:'error',message:String(e?.message||e)});}return;}
 if(m.type!=='frame')return;
 try{
  if(!model)throw Error('Face model not ready');
  const start=performance.now(),r=model.detectForVideo(m.bitmap,m.timestamp);
  self.postMessage({type:'result',timestamp:m.timestamp,latency:performance.now()-start,landmarks:r.faceLandmarks?.[0]||[],matrix:r.facialTransformationMatrixes?.[0]||null});
 }catch(e){self.postMessage({type:'error',message:String(e?.message||e)});}
 finally{m.bitmap?.close();}
};
