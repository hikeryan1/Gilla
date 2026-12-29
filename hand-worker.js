// Runs camera hand inference off the rendering thread when supported.
// Only locally transferred ImageBitmaps are processed; no camera frame is sent over the network.
const VISION='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/';
const MODEL='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
let tracker=null,loading=false;
async function initialize(){
 if(loading||tracker)return;
 loading=true;
 try{
  const {FilesetResolver,HandLandmarker}=await import(VISION+'vision_bundle.mjs');
  const files=await FilesetResolver.forVisionTasks(VISION+'wasm');
  let delegate='GPU';
  const create=delegate=>HandLandmarker.createFromOptions(files,{
   baseOptions:{modelAssetPath:MODEL,delegate},runningMode:'VIDEO',numHands:2,
   minHandDetectionConfidence:.38,minHandPresenceConfidence:.38,minTrackingConfidence:.42
  });
  try{tracker=await create('GPU');}
  catch(error){delegate='CPU';tracker=await create('CPU');}
  self.postMessage({type:'ready',delegate});
 }catch(error){self.postMessage({type:'error',message:String(error?.message||error)});}
 finally{loading=false;}
}
self.onmessage=async(event)=>{
 const m=event.data;
 if(m.type==='init'){await initialize();return;}
 if(m.type==='close'){if(tracker)tracker.close();tracker=null;return;}
 if(m.type!=='frame')return;
 const bitmap=m.bitmap;
 try{
  if(!tracker)throw new Error('Hand worker is not ready');
  const start=performance.now();
  const result=tracker.detectForVideo(bitmap,m.timestamp);
  const labels=(result.handedness||result.handednesses||[]).map(categories=>{
   const c=categories[0];return {label:c?.categoryName||c?.displayName,score:c?.score||0};
  });
  self.postMessage({type:'result',sequence:m.sequence,timestamp:m.timestamp,latency:performance.now()-start,
   multiHandLandmarks:result.landmarks||[],multiHandedness:labels});
 }catch(error){self.postMessage({type:'error',message:String(error?.message||error)});}
 finally{bitmap?.close();}
};
