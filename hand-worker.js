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
  async function initializeDelegate(name){
   const instance=await create(name);
   try{
    // Compile shaders before gameplay, then time two steady synthetic frames.
    const warmup=new OffscreenCanvas(480,360);
    const ctx=warmup.getContext('2d');ctx.fillStyle='#888';ctx.fillRect(0,0,480,360);
    const bitmap=warmup.transferToImageBitmap();
    let samples=[];
    try{
     instance.detectForVideo(bitmap,1);
     for(let n=2;n<=3;n++){const t=performance.now();instance.detectForVideo(bitmap,n);samples.push(performance.now()-t);}
    }finally{bitmap.close();}
    return {instance,ms:Math.min(...samples)};
   }catch(error){instance.close();throw error;}
  }
  let active,benchmark={};
  try{active=await initializeDelegate('GPU');benchmark.GPU=active.ms;}
  catch(error){delegate='CPU';active=await initializeDelegate('CPU');benchmark.CPU=active.ms;}
  if(delegate==='GPU'&&active.ms>95){
   // A slow/software GPU can be worse than CPU. Benchmark sequentially to avoid holding two models in memory.
   const gpuMs=active.ms;active.instance.close();active=null;
   try{
    const cpu=await initializeDelegate('CPU');benchmark.CPU=cpu.ms;
    if(cpu.ms<=gpuMs*1.08){active=cpu;delegate='CPU';}
    else{cpu.instance.close();active=await initializeDelegate('GPU');delegate='GPU';benchmark.GPU=active.ms;}
   }catch(error){active=await initializeDelegate('GPU');delegate='GPU';benchmark.GPU=active.ms;}
  }
  tracker=active.instance;
  self.postMessage({type:'ready',delegate,benchmarkMs:Math.round(active.ms),benchmark});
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
  self.postMessage({type:'result',sequence:m.sequence,timestamp:m.timestamp,region:m.region,latency:performance.now()-start,
   multiHandLandmarks:result.landmarks||[],multiHandWorldLandmarks:result.worldLandmarks||[],multiHandedness:labels});
 }catch(error){self.postMessage({type:'error',message:String(error?.message||error)});}
 finally{bitmap?.close();}
};
