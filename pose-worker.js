// Independent, latest-frame-only lightweight full-body model. Camera stays local.
const VISION='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/';
const MODEL='https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
let model=null;
async function initialize(){
 const {FilesetResolver,PoseLandmarker}=await import(VISION+'vision_bundle.mjs');
 const files=await FilesetResolver.forVisionTasks(VISION+'wasm');
 const benchmark={};
 async function warm(delegate){
  const instance=await PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:MODEL,delegate},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.45,minPosePresenceConfidence:.43,minTrackingConfidence:.45,outputSegmentationMasks:false});
  try{
   const c=new OffscreenCanvas(320,240),ctx=c.getContext('2d');ctx.fillStyle='#888';ctx.fillRect(0,0,320,240);const bitmap=c.transferToImageBitmap();
   let ms;
   try{
    instance.detectForVideo(bitmap,1);
    const start=performance.now();instance.detectForVideo(bitmap,2);ms=performance.now()-start;
   }finally{bitmap.close();}
   benchmark[delegate]=Math.round(ms);return {instance,ms,delegate};
  }catch(e){instance.close();throw e;}
 }
 let choice;
 try{choice=await warm('GPU');}catch(e){choice=await warm('CPU');}
 if(choice.delegate==='GPU'&&choice.ms>110){
  const gpuMs=choice.ms;choice.instance.close();choice=null;
  try{
   const cpu=await warm('CPU');
   if(cpu.ms<=gpuMs*1.15)choice=cpu;
   else{cpu.instance.close();choice=await warm('GPU');}
  }catch(e){choice=await warm('GPU');}
 }
 model=choice.instance;
 self.postMessage({type:'ready',delegate:choice.delegate,benchmarkMs:Math.round(choice.ms),benchmark});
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
