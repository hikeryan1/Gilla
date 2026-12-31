import {sampleMarker,compatible,updateTrack,relativeDepth,mappedTriggers,clamp,cameraConstraints,oppositeFacing,projectedX} from './joy-motion-core.js?v=3';
import {createColorScanner,createIdentityState,clearIdentity,identifyControllers,automaticTriggerAssignments,createQuickAcquire,quickAcquire,controllerCandidates,tappedController,markEdgeComponents} from './joy-identity-core.js?v=5';
import {createAprilScanner,tagDetections} from './joy-apriltag-core.js?v=2';
import {createScanMailbox,resetScanMailbox,beginScan,acceptScan,scanTimedOut} from './joy-scan-core.js';
import {createVideoFrameGate,decodedFrameCounter,acceptVideoFrame,videoFrameHealth} from './joy-video-core.js?v=2';
import {createHandAlignment,updateHandAlignment,handScreenX} from './joy-arm-visual-core.js?v=3';
import {createJoyPoseTracker} from './joy-pose-tracker.js?v=2';
import {observedArms,freshArm,matchingMarker} from './joy-arm-pose-core.js?v=2';
import {objectButtons} from './joy-sandbox-core.js?v=3';
import {readGamepads,inputChanges,identify,checkPair} from './controller-test-core.js';
const $=id=>document.getElementById(id),video=$('video'),preview=$('preview'),pctx=preview.getContext('2d',{willReadFrequently:true}),hands=$('hands'),hctx=hands.getContext('2d');
let mode=$('tracking-mode')?.value==='tag'?'tag':'color',W=mode==='tag'?640:320,H=mode==='tag'?480:240;const capture=document.createElement('canvas');capture.width=preview.width=W;capture.height=preview.height=H;const captureCtx=capture.getContext('2d',{willReadFrequently:true}),dock=$('live-camera-dock');
const SIDES=['left','right'],COLORS={left:'#71bbf3',right:'#ff9b86'};
const makeScanner=()=>mode==='tag'?createAprilScanner(W,H):createColorScanner(W,H);
let scan=makeScanner();const identity=createIdentityState(),mail=createScanMailbox();
let scanWorker=null,captureTimer=null,workerUnavailable=false,workerDrops=0,workerReplies=0,workerTimeouts=0,lastNativeFrame=-Infinity,scanLatency=0,scanSkips=0,videoGate=createVideoFrameGate(),cameraStartedAt=0,lastPlayAttempt=0,playPending=false,cameraHealth='off',cameraError='',rebindAttempts=0,lastRebindAt=0,frameCallback=null,presented=0,observedPresented=0,observedDecoded=null,frameSerial=0,videoFpsAt=0,videoFpsCount=0,videoFPS=0;
let auto=null,quick=createQuickAcquire(),alignment=createHandAlignment(),lastSetupMessage=0,lastTrackingMessage=0,lastCandidates=[],colorCounts={left:0,right:0};
let room=null,previewAt=0;
const poseTracker=createJoyPoseTracker(video),poseToggle=$('arm-ai');
let armObservations={left:null,right:null},armHistory={left:[],right:[]},armReferences={left:null,right:null},mapGrabSide=null,mapGrabUntil=0,grabAssignments={};
try{grabAssignments=JSON.parse(localStorage.getItem('gilla-joy-grabs-v1')||'{}')||{};}catch{}
if(poseToggle)poseToggle.onchange=()=>{if(stream&&poseToggle.checked)poseTracker.start();else poseTracker.stop();};
if($('room-view'))import('./joy-room.js?v=19').then(m=>m.createJoyRoom()).then(value=>{room=value;}).catch(error=>{console.warn('Room unavailable',error);const el=$('room-load');if(el&&!el.hidden)el.textContent='The 3D room could not load. Camera tracking is still available below.';const menu=$('relay-menu-copy');if(menu)menu.textContent='The 3D station could not load. Try reloading in Safari, or open the practice room.';});
let imageRect={x:0,y:0,w:1,h:1},motionQueue=[];
const correctTracks=(source,rect)=>Object.fromEntries(SIDES.map(k=>{const a=source[k];return [k,a?{...a,x:clamp((a.x-rect.x)/rect.w,0,1),y:clamp((a.y-rect.y)/rect.h,0,1),...(Number.isFinite(a.motionX)?{motionX:clamp((a.motionX-rect.x)/rect.w,0,1),motionY:clamp((a.motionY-rect.y)/rect.h,0,1)}:{})}:null];}));
let facing="user",activeFacing="user",stream=null,starting=false,requestId=0,frame=null,lastFrameAt=0,settings={left:null,right:null},tracks={left:null,right:null},lastSeen={left:null,right:null},neutral={left:0,right:0},selected=null,assignments={},devices=[],mapSide=null,mapUntil=0,stats={left:{seen:0,frames:0,max:0},right:{seen:0,frames:0,max:0}},fps=0,frameCount=0,fpsAt=0,prevUI=0,trigger={left:false,right:false,available:{}},animationId=0;
let remembered={};try{remembered=JSON.parse(localStorage.getItem('gilla-joy-triggers-v1')||'{}')||{};}catch{}
function saveMapping(side,a){remembered[side]={id:a.id,button:a.button};try{localStorage.setItem('gilla-joy-triggers-v1',JSON.stringify(remembered));}catch{}}
function restoreMappings(){
 for(const k of SIDES){
  if(devices.some(d=>d.key===assignments[k]?.key))continue;
  const m=remembered[k];if(!m||!Number.isInteger(m.button))continue;
  const matches=devices.filter(d=>d.id===m.id&&d.buttons[m.button]);
  if(matches.length===1){const d=matches[0],other=assignments[k==='left'?'right':'left'];if(other?.key!==d.key||other?.button!==m.button)assignments[k]={key:d.key,index:d.index,id:d.id,button:m.button};}
 }
}
const say=t=>$('instruction').textContent=t;
const previewVisible=()=>!dock||($('room-setup')?.open&&!document.body.classList.contains('play-view'));
const cameraLabel=f=>f==='environment'?'Rear camera':'Front camera';
function refreshCameraButton(){
 $('switch-camera').textContent=facing==='environment'?'Use front camera':'Use rear camera';
 $('switch-camera').disabled=starting;
 $('switch-camera').setAttribute('aria-label', facing==='environment'?'Switch to front camera':'Switch to rear camera');
}
function stopFramePump(){
 if(captureTimer!==null){clearInterval(captureTimer);captureTimer=null;}
 if(frameCallback!==null){video.cancelVideoFrameCallback?.(frameCallback);frameCallback=null;}
}
function ensureVideoPlaying(t,force=false){
 if(!stream||(!force&&(!video.paused||t-lastPlayAttempt<1000)))return;
 if(playPending&&t-lastPlayAttempt<1600)return;
 lastPlayAttempt=t;const id=requestId;playPending=true;
 try{
  Promise.resolve(video.play()).then(()=>{if(id===requestId)cameraError='';},e=>{if(id===requestId)cameraError=e?.message||'Video playback was blocked';}).finally(()=>{if(id===requestId)playPending=false;});
 }catch(e){playPending=false;cameraError=e?.message||'Video playback was blocked';}
}
function resetScanner(){
 resetScanMailbox(mail);scanWorker?.terminate();scanWorker=null;workerDrops=0;workerReplies=0;scan=makeScanner();
 if(!stream||workerUnavailable||typeof Worker!=='function')return;
 try{
  const w=new Worker(new URL('./joy-scan-worker.js?v=6',import.meta.url),{type:'module'});scanWorker=w;
  w.onmessage=e=>{
   if(w!==scanWorker||!stream)return;
   const now=performance.now(),buttons=mail.pending?.trigger;workerReplies++;workerTimeouts=0;
   if(!acceptScan(mail,e.data,now,205)){workerDrops++;return;}
   workerDrops=0;applyCandidates(e.data.candidates,e.data.stamp,e.data.rect,buttons);
   // If capture produced a newer frame while the worker was busy, take
   // that newest frame now instead of waiting for another timer tick.
   if(presented!==observedPresented)try{drawPreview(performance.now());}catch(e){cameraError=e?.message||'Camera capture failed';}
  };
  w.onerror=()=>{if(w===scanWorker){workerUnavailable=true;resetScanner();}};
 }catch{workerUnavailable=true;scanWorker=null;}
}
function startFramePump(){
 stopFramePump();const id=requestId;
 // Drive capture independently of rendering, video timestamps and worker replies.
 // A video with currentTime === 0 can still deliver new pixels.
 const each=()=>{
  if(!stream||requestId!==id)return;
  const now=performance.now();
  ensureVideoPlaying(now);
  // Reattach the existing authorized stream after genuine frame stalls,
  // with bounded retries and backoff. No new permission request.
  const stale=now-(videoGate.lastFreshAt??cameraStartedAt);
  if(stale<250&&now-lastRebindAt>2000)rebindAttempts=0;
  if(stale>1900&&rebindAttempts<3&&now-lastRebindAt>1900+rebindAttempts*1700){
   rebindAttempts++;lastRebindAt=now;playPending=false;
   try{video.pause?.();video.srcObject=null;video.srcObject=stream;ensureVideoPlaying(now,true);}catch(e){cameraError=e?.message||'Video reconnection failed';}
  }
  if(now-lastNativeFrame>=65){try{drawPreview(now);}catch(e){cameraError=e?.message||'Camera capture failed';}
   if(poseToggle?.checked)poseTracker.tick(now,null);}
 };
 // Capture on actual newly presented frames when Safari provides them.
 // The timer remains a watchdog for browsers with frozen frame callbacks.
 lastNativeFrame=-Infinity;
 if(typeof video.requestVideoFrameCallback==='function'){
  const next=()=>{if(!stream||id!==requestId)return;presented++;lastNativeFrame=performance.now();
   try{drawPreview(lastNativeFrame);}catch(e){cameraError=e?.message||'Camera capture failed';}
   if(poseToggle?.checked)poseTracker.tick(lastNativeFrame,'native:'+presented);
   try{frameCallback=video.requestVideoFrameCallback(next);}catch{frameCallback=null;lastNativeFrame=-Infinity;}
  };
  try{frameCallback=video.requestVideoFrameCallback(next);}catch{frameCallback=null;}
 }
 captureTimer=setInterval(each,25);
 each();
}
function resetMarkerCalibration(){
 armHistory={left:[],right:[]};armReferences={left:null,right:null};resetScanner();auto=null;quick=createQuickAcquire();alignment=createHandAlignment();lastCandidates=[];colorCounts={left:0,right:0};lastFrameAt=0;lastTrackingMessage=0;for(const side of SIDES)clearIdentity(identity,side);
 settings={left:null,right:null};motionQueue=[];tracks={left:null,right:null};lastSeen={left:null,right:null};neutral={left:0,right:0};stats={left:{seen:0,frames:0,max:0},right:{seen:0,frames:0,max:0}};selected=null;refreshCalibration();
}
function beginAutoCalibration(){
 resetMarkerCalibration();auto=true;
 say(mode==='tag'?'AprilTag tracking is on. Show the printed left and right tags to the camera. No motion calibration is required.':'Automatic tracking is on. Keep both controllers in view. Hold ZL or ZR and gently move that controller if it is not found.');
}
function refreshCalibration(){
 if($('auto-calibrate'))$('auto-calibrate').disabled=!stream;
 if($('flip-hands'))$('flip-hands').disabled=!stream;
 if($('find-red')){$('find-red').disabled=!stream||mode==='tag';$('find-red').hidden=mode==='tag';}
 if($('tracking-mode'))$('tracking-mode').disabled=starting;
 

 for(const side of SIDES){$('cal-'+side).disabled=!stream||mode==='tag';$('cal-'+side).classList.toggle('selected',selected===side);}
 $('neutral').disabled=!stream||!SIDES.every(k=>tracks[k]?.visible);
}
function stopCamera(){
 poseTracker.stop();armObservations={left:null,right:null};armHistory={left:[],right:[]};armReferences={left:null,right:null};stopFramePump();resetScanMailbox(mail);scanWorker?.terminate();scanWorker=null;
 requestId++;starting=false;playPending=false;stream?.getTracks().forEach(t=>t.stop());stream=null;video.pause?.();video.srcObject=null;if(dock)dock.hidden=true;videoGate=createVideoFrameGate();cameraHealth='off';cameraError='';frame=null;selected=null;auto=null;motionQueue=[];tracks={left:null,right:null};lastSeen={left:null,right:null};lastFrameAt=0;fps=0;
 $('start').disabled=false;$('stop').disabled=true;$('cover').hidden=false;$('camera-status').textContent=cameraLabel(facing)+' selected · off';refreshCameraButton();pctx.clearRect(0,0,W,H);say(mode==='tag'?'Start the camera and show the printed AprilTags.':'Start the camera to track controllers automatically.');refreshCalibration();
}
async function startCamera(){
 if(starting||stream)return;starting=true;const id=++requestId;refreshCameraButton();
 $('start').disabled=true;$('stop').disabled=false;$('camera-status').textContent='Requesting '+cameraLabel(facing).toLowerCase()+'…';
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera unavailable in this browser. Open the HTTPS page directly in Safari.');
  const constraints=cameraConstraints(facing);if(mode==='tag'){constraints.video.width={ideal:1280};constraints.video.height={ideal:960};constraints.video.frameRate={ideal:60,max:60};}
  const s=await navigator.mediaDevices.getUserMedia(constraints);
  if(id!==requestId){s.getTracks().forEach(t=>t.stop());return;}
  stream=s;activeFacing=s.getVideoTracks()[0]?.getSettings?.().facingMode||facing;
  // Keep the actual video visible even when the setup panel is closed/fullscreen.
  if(dock)dock.hidden=false;video.muted=true;video.playsInline=true;video.autoplay=true;video.srcObject=s;
  cameraStartedAt=performance.now();videoFpsAt=cameraStartedAt;videoFpsCount=0;videoFPS=0;lastPlayAttempt=0;playPending=false;videoGate=createVideoFrameGate();cameraHealth='starting';cameraError='';rebindAttempts=0;lastRebindAt=cameraStartedAt;presented=observedPresented=frameSerial=0;observedDecoded=null;workerUnavailable=false;scanLatency=scanSkips=workerTimeouts=0;
  s.getVideoTracks().forEach(t=>t.addEventListener('ended',()=>{if(stream===s){stopCamera();say('Camera disconnected. Start it again.');}}));
  $('cover').hidden=true;$('camera-status').textContent=cameraLabel(activeFacing)+' · starting video';beginAutoCalibration();fpsAt=performance.now();frameCount=0;refreshCalibration();ensureVideoPlaying(performance.now(),true);startFramePump();if(poseToggle?.checked)poseTracker.start();
 }catch(e){if(id===requestId){stopCamera();say(facing==='environment'&&(e?.name==='OverconstrainedError'||e?.name==='NotFoundError')?'Rear camera not available. Switch back to the front camera and try again.':(e?.message||'Camera permission was not granted.'));$('camera-status').textContent=cameraLabel(facing)+' unavailable';}}
 finally{if(id===requestId){starting=false;refreshCameraButton();refreshCalibration();}}
}
$('start').onclick=startCamera;$('stop').onclick=stopCamera;
if($('tracking-mode'))$('tracking-mode').onchange=()=>{
 const next=$('tracking-mode').value==='tag'?'tag':'color';if(next===mode)return;
 const restart=!!stream;stopCamera();mode=next;W=mode==='tag'?640:320;H=mode==='tag'?480:240;capture.width=preview.width=W;capture.height=preview.height=H;
 resetMarkerCalibration();
 say(mode==='tag'?'AprilTag mode selected. Print the markers, then start the camera.':'Color tracking selected. Start the camera and move each controller to confirm.');
 if(restart)void startCamera();
};
$('reset').onclick=()=>{if(stream)beginAutoCalibration();else{resetMarkerCalibration();say('Start camera for automatic calibration.');}};
if($('flip-hands'))$('flip-hands').onclick=()=>{alignment.flip=!alignment.flip;alignment.locked=true;motionQueue=[];say('Hand view flipped. Left and right controller identities are unchanged.');};
if($('auto-calibrate'))$('auto-calibrate').onclick=()=>{if(stream){stopCamera();void startCamera();}};
if($('find-red'))$('find-red').onclick=()=>{
 if(!stream||mode==='tag')return;
 // Keep left-hand tracking and camera running. Discard only the suspect red
 // identity; its replacement must pass the motion-based acquisition checks.
 settings.right=null;clearIdentity(identity,'right');quick.right=null;tracks.right=null;lastSeen.right=null;neutral.right=0;stats.right={seen:0,frames:0,max:0};motionQueue=[];selected=null;auto=true;lastTrackingMessage=performance.now();refreshCalibration();
 say('Finding red Joy-Con again. Hold ZR and gently move only that controller until R appears.');
};
$('switch-camera').onclick=()=>{
 if(starting)return;
 const restart=!!stream;stopCamera();facing=oppositeFacing(facing);activeFacing=facing;resetMarkerCalibration();refreshCameraButton();
 $('camera-status').textContent=cameraLabel(facing)+' selected · off';
 say(cameraLabel(facing)+' selected. Tracking restarts automatically.');
 if(restart)startCamera();
};
SIDES.forEach(side=>{$('cal-'+side).onclick=()=>{selected=side;refreshCalibration();say('Tap a solid, bright color on your '+side+' controller in the camera preview.');};$('map-'+side).onclick=()=>{mapGrabSide=null;mapSide=side;mapUntil=performance.now()+10000;$('mapping-message').textContent='Release the triggers, then press '+(side==='left'?'ZL':'ZR')+' within 10 seconds.';};});
for(const side of SIDES){
 const button=$('map-grab-'+side);if(button)button.onclick=()=>{
  mapSide=null;mapGrabSide=side;mapGrabUntil=performance.now()+10000;
  $('grab-mapping-message').textContent='Release all buttons, then press '+(side==='left'?'the left down arrow':'X on the right Joy-Con')+'.';
 };
}
preview.addEventListener('pointerdown',e=>{
 if(mode==='tag'||!selected||!frame)return;const rect=preview.getBoundingClientRect(),side=selected,x=(e.clientX-rect.left)/rect.width*W,y=(e.clientY-rect.top)/rect.height*H,m=tappedController(lastCandidates,x/W,y/H)??sampleMarker(frame.data,W,H,x,y),other=side==='left'?'right':'left';
 if(!m){say('Choose a solid, bright color patch. A gray, dark, or tiny patch cannot be tracked reliably.');return;}
 if(!compatible(m,settings[other])){say('These two colors are too similar. Use distinct bright colors, then try again.');return;}
 settings[side]=m;quick[side]=null;clearIdentity(identity,side);tracks[side]=null;lastSeen[side]=null;neutral[side]=0;stats[side]={seen:0,frames:0,max:0};selected=null;refreshCalibration();say(settings[other]?'Both colors calibrated. Move one hand at a time and watch the virtual hands.':'Now calibrate the other controller.');
});
$('neutral').onclick=()=>{if(SIDES.every(k=>tracks[k]?.visible)){for(const k of SIDES)neutral[k]=tracks[k].area;say('Neutral apparent size saved. Depth is an estimate based on marker size.');}};
function readPads(t){
 try{
  const next=readGamepads(navigator.getGamepads?.()||[]),changes=inputChanges(devices,next);devices=next;restoreMappings();
  {
   const mapped=automaticTriggerAssignments(devices,assignments);
   if(mapped!==assignments&&(mapped.left!==assignments.left||mapped.right!==assignments.right)){$('mapping-message').textContent='Both Joy-Con triggers mapped automatically.';}
   if(mapSide&&mapped[mapSide]!==assignments[mapSide]&&mapped[mapSide])mapSide=null;
   assignments=mapped;
  }
  if(mapSide&&t>mapUntil){mapSide=null;$('mapping-message').textContent='No trigger detected. Tap Map again and press the intended trigger.';}
  if(mapSide&&changes.presses.length){
   const evt=changes.presses[0],other=mapSide==='left'?'right':'left';
   if(assignments[other]?.key===evt.key&&assignments[other]?.button===evt.button){$('mapping-message').textContent='That input is already mapped to the other hand. Try the intended trigger.';}
   else{assignments=identify(assignments,mapSide,evt);saveMapping(mapSide,assignments[mapSide]);mapSide=null;$('mapping-message').textContent=checkPair(assignments,devices).text;}
  }
  if(mapGrabSide&&t>mapGrabUntil){mapGrabSide=null;$('grab-mapping-message').textContent='No button detected. Tap Map again.';}
  if(mapGrabSide&&changes.presses.length){
   const evt=changes.presses[0],other=mapGrabSide==='left'?'right':'left';
   const duplicate=[assignments.left,assignments.right,grabAssignments[other]].some(a=>a&&a.id===evt.id&&a.button===evt.button);
   if(duplicate)$('grab-mapping-message').textContent='That button is already used. Press the intended pickup button.';
   else{grabAssignments=identify(grabAssignments,mapGrabSide,evt);try{localStorage.setItem('gilla-joy-grabs-v1',JSON.stringify(grabAssignments));}catch{}mapGrabSide=null;$('grab-mapping-message').textContent='Pickup button saved.';}
  }
  trigger=mappedTriggers(devices,assignments);
  if(!mapSide&&devices.length&&(!trigger.available.left||!trigger.available.right)&&t-lastSetupMessage>3500){
   const side=!trigger.available.left?'left':'right';lastSetupMessage=t;
   $('mapping-message').textContent='Unknown controller layout. Tap Map '+(side==='left'?'ZL':'ZR')+' once to identify its trigger.';
  }
 }catch(e){devices=[];trigger=mappedTriggers([],assignments);}
}
function drawPreview(t){
 if(!stream||video.readyState<2||!video.videoWidth||!video.videoHeight)return;
 // Never spend a main-thread canvas readback on a frame that cannot be
 // submitted. A slow worker is restarted, not replaced by slower inline
 // processing merely because it missed a deadline.
 if(scanWorker&&mail.pending){
  if(!scanTimedOut(mail,t,workerReplies?420:1200)){scanSkips++;return;}
  if(++workerTimeouts>=2)workerUnavailable=true;resetScanner();
 }
 const vw=video.videoWidth,vh=video.videoHeight,scale=Math.min(W/vw,H/vh),dw=vw*scale,dh=vh*scale;
 const rect={x:(W-dw)/2/W,y:(H-dh)/2/H,w:dw/W,h:dh/H};
 captureCtx.fillStyle='#080e0b';captureCtx.fillRect(0,0,W,H);captureCtx.drawImage(video,(W-dw)/2,(H-dh)/2,dw,dh);
 const fresh=captureCtx.getImageData(0,0,W,H);
 // Never gate acquisition on video.currentTime. Stalled/duplicate sources must
 // not produce repeated movement samples, regardless of callback frequency.
 const decoded=decodedFrameCounter(video);
 if(presented!==observedPresented||(Number.isFinite(decoded)&&Number.isFinite(observedDecoded)&&decoded>observedDecoded))frameSerial++;
 observedPresented=presented;observedDecoded=decoded;
 if(!acceptVideoFrame(videoGate,fresh.data,frameSerial,t))return;
 frame=mode==='color'?fresh:null;
 // The real video is visible in the lab / compact game dock; the game setup
 // also gets a continuously updated copy, independent of the tracking worker.
 if(previewVisible()){pctx.clearRect(0,0,W,H);if(dock)pctx.drawImage(capture,0,0);}
 // Capture the actual buttons with the image, not with the delayed scan reply.
 readPads(t);
 const buttons={left:trigger.left,right:trigger.right,available:{...trigger.available}};
 if(scanWorker){
  try{
   const ticket=beginScan(mail,t);ticket.trigger=buttons;
   const rgba=mode==='tag'?fresh.data.buffer:fresh.data.slice().buffer;
   scanWorker.postMessage({...ticket,width:W,height:H,rect,rgba,mode},[rgba]);return;
  }catch{workerUnavailable=true;resetScanner();}
 }
 applyCandidates(mode==='tag'?scan(fresh.data,rect):markEdgeComponents(scan(fresh.data),rect),t,rect,buttons);
}
function applyCandidates(candidates,t,rect,buttons=trigger){
 const age=Math.max(0,performance.now()-t);scanLatency=scanLatency?scanLatency*.75+age*.25:age;
 imageRect=rect;lastFrameAt=t;lastCandidates=candidates;let detections;
 if(mode==='tag'){
  detections=tagDetections(candidates);
  for(const side of SIDES){const tag=detections[side];colorCounts[side]=Number(!!tag);if(tag&&!settings[side]){settings[side]=tag;neutral[side]=tag.area;}if(tag){const angle=tag.roll-settings[side].roll;detections[side]={...tag,relativeRoll:Math.atan2(Math.sin(angle),Math.cos(angle))};}}
  if(t-lastTrackingMessage>600){lastTrackingMessage=t;const found=SIDES.filter(k=>detections[k]);
   say(found.length===2?'Both AprilTags identified. Bluetooth triggers control virtual movement.':found.length===1?'Tracking '+found[0]+' tag. Show the other printed marker to the camera.':'Searching for the two printed AprilTags. Keep the full black square and white border visible.');}
 }else{
 for(const k of SIDES)colorCounts[k]=controllerCandidates(k,candidates).length;
 if(auto){
  // Try standard colored Joy-Cons anywhere in view; assign each hand immediately.
  for(const side of SIDES){
   if(settings[side]||selected===side)continue;
   const found=quickAcquire(quick,side,candidates,{pressed:trigger[side]&&trigger.available[side]});
   if(found){settings[side]=found;neutral[side]=found.area;clearIdentity(identity,side);}
  }
  if(SIDES.every(k=>settings[k])){
   auto=null;selected=null;say('Both controllers recognized. Tracking stays automatic.');
  }else if(!selected&&t-lastTrackingMessage>650){
   lastTrackingMessage=t;
   const missing=SIDES.filter(k=>!settings[k]),visible=missing.filter(k=>colorCounts[k]>0);
   const names=ks=>ks.map(k=>k==='left'?'blue (left)':'red (right)').join(' and ');
   say(visible.length?'Color visible: '+names(visible)+'. Hold the matching ZL/ZR and gently move that controller to confirm.': 'No '+names(missing)+' color found. Keep the colored shells in the camera preview, with even lighting.');

  }
 }
 detections=identifyControllers(identity,settings,candidates,t);
 }
 // Never silently replace the calibrated color profile after occlusion.
 // The identity tracker can reacquire a moving matching component; a new
 // profile requires deliberate re-identification (Find red Joy-Con).

 for(const side of SIDES){
  tracks[side]=updateTrack(tracks[side],detections[side],t);
  if(mode==='tag'&&detections[side]&&tracks[side])Object.assign(tracks[side],{motionX:detections[side].x,motionY:detections[side].y,captureHeld:!!(buttons[side]&&buttons.available?.[side]),captureAnyHeld:!!((buttons.left&&buttons.available?.left)||(buttons.right&&buttons.available?.right))});
  const track=tracks[side];if(settings[side])stats[side].frames++;
  if(track?.visible){if(!track.partial){lastSeen[side]=track;stats[side].seen++;}stats[side].max=Math.max(stats[side].max,track.speed);
   if(!neutral[side])neutral[side]=track.area;if(!previewVisible())continue;const b=track.box;
   pctx.strokeStyle=COLORS[side];pctx.lineWidth=2;if(track.corners){pctx.beginPath();track.corners.forEach((p,i)=>i?pctx.lineTo(p.x*W,p.y*H):pctx.moveTo(p.x*W,p.y*H));pctx.closePath();pctx.stroke();}else pctx.strokeRect(b.x*W,b.y*H,b.w*W,b.h*H);pctx.beginPath();pctx.arc(track.x*W,track.y*H,4,0,2*Math.PI);pctx.stroke();
   pctx.fillStyle=COLORS[side];pctx.font='bold 11px system-ui';pctx.fillText(side==='left'?'L':'R',clamp(b.x*W,2,W-12),Math.max(12,b.y*H-4));
  }
 }
 // Preserve each accepted camera observation until the next game frame.
 // One tiny, bounded queue; no images or video are retained.
 if(previewVisible()&&poseTracker.sample&&Math.abs(t-poseTracker.sample.timestamp)<310){
  const pose=poseTracker.sample.landmarks;
  for(const ids of [[11,13,15],[12,14,16]]){
   const joints=ids.map(i=>pose[i]);if(!joints.every(p=>p&&Math.min(p.visibility??1,p.presence??1)>.45&&Number.isFinite(p.x+p.y)))continue;
   const points=joints.map(p=>[(rect.x+p.x*rect.w)*W,(rect.y+p.y*rect.h)*H]);
   pctx.strokeStyle='#a3f2a9';pctx.lineWidth=2;pctx.beginPath();points.forEach(([x,y],i)=>i?pctx.lineTo(x,y):pctx.moveTo(x,y));pctx.stroke();
   pctx.fillStyle='#d8ffda';for(const [x,y] of points){pctx.beginPath();pctx.arc(x,y,3,0,2*Math.PI);pctx.fill();}
  }
 }
 const aligned=correctTracks(tracks,rect);
 for(const k of SIDES){const a=aligned[k];if(a?.visible&&!a.partial&&Number.isFinite(a.t)&&armHistory[k].at(-1)?.t!==a.t)armHistory[k].push(a);armHistory[k]=armHistory[k].filter(p=>t-p.t<=550).slice(-24);}
 if(updateHandAlignment(alignment,aligned.left,aligned.right,activeFacing))motionQueue=[];
 if(room){motionQueue.push({at:t,tracks:correctTracks(tracks,rect),trigger:{left:buttons.left,right:buttons.right,available:{...buttons.available}}});if(motionQueue.length>8)motionQueue.shift();}
 frameCount++;if(t-fpsAt>=900){fps=frameCount*1000/(t-fpsAt);frameCount=0;fpsAt=t;}
}
function armLine(ctx,points,color,width){ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=width+3;ctx.strokeStyle='#101a16';ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();}
function renderHands(t){
 const c=hctx,w=hands.width,h=hands.height;
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#24382f');g.addColorStop(1,'#102019');c.fillStyle=g;c.fillRect(0,0,w,h);
 c.strokeStyle='#344b3e';c.lineWidth=1;for(let i=1;i<8;i++){c.beginPath();c.moveTo(i*w/8,0);c.lineTo(i*w/8,h);c.stroke();}for(let i=1;i<6;i++){c.beginPath();c.moveTo(0,i*h/6);c.lineTo(w,i*h/6);c.stroke();}
 c.font='13px system-ui';c.fillStyle='#a9bbae';c.fillText('Camera-relative hand projection',16,24);
 const markerFor=side=>tracks[side]?.visible&&t-(tracks[side]?.t??-Infinity)<250?tracks[side]:lastSeen[side];
 for(const side of SIDES){
  const tr=markerFor(side),observed=tr&&tr===tracks[side]&&!tr.partial;
  c.globalAlpha=observed?1:.7;
  const depth=tr?relativeDepth(tr.area,neutral[side]):1,scale=clamp(1/depth,.65,1.55);
  const x=tr?handScreenX(clamp((tr.x-imageRect.x)/imageRect.w,0,1),activeFacing,alignment.flip):(side==='left'?.25:.75);
  const wrist=[clamp(x,.03,.97)*w,clamp((tr?clamp((tr.y-imageRect.y)/imageRect.h,0,1):.72)*h,30,h-28)];
  const obs=freshArm(armObservations[side],t)?armObservations[side]:null;
  const projectJoint=p=>[handScreenX(p.x,activeFacing,alignment.flip)*w,p.y*h];
  const shoulder=obs?projectJoint(obs.screenShoulder):[side==='left'?w*.22:w*.78,h+14];
  if(!observed&&obs){const q=projectJoint(obs.screenWrist);wrist[0]=q[0];wrist[1]=q[1];}
  const dx=wrist[0]-shoulder[0],dy=wrist[1]-shoulder[1],len=Math.max(1,Math.hypot(dx,dy));
  const bend=Math.min(16,len*.075)*(side==='left'?-1:1),elbow=obs?projectJoint(obs.screenElbow):[clamp(shoulder[0]+dx*.5+bend,0,w),shoulder[1]+dy*.5];
  armLine(c,[shoulder,elbow,wrist],COLORS[side],19*scale);
  c.save();c.translate(...wrist);c.rotate(tr&&Number.isFinite(tr.roll)?tr.roll*(activeFacing==='user'?-1:1)*(alignment.flip?-1:1):Math.atan2(dy,dx)+Math.PI/2);c.fillStyle=trigger[side]?'#e4f6ac':COLORS[side];c.strokeStyle='#111d18';c.lineWidth=3;
  c.beginPath();if(c.roundRect)c.roundRect(-15*scale,-25*scale,30*scale,42*scale,9*scale);else c.rect(-15*scale,-25*scale,30*scale,42*scale);c.fill();c.stroke();c.restore();
  c.fillStyle='#f1f5e9';c.font='bold 14px system-ui';c.fillText((side==='left'?'L':'R')+(observed?'':' · held'),wrist[0]-12,wrist[1]-24);
 }
 c.globalAlpha=1;
}
function updateUI(t){
 if(t-prevUI<100)return;prevUI=t;
 if(stream&&t-lastFrameAt>250&&lastFrameAt){for(const k of SIDES)tracks[k]=updateTrack(tracks[k],null,t);fps=0;}
 if(stream){
  const muted=!!stream.getVideoTracks()[0]?.muted;
  if(t-videoFpsAt>=900){videoFPS=(videoGate.accepted-videoFpsCount)*1000/(t-videoFpsAt);videoFpsAt=t;videoFpsCount=videoGate.accepted;}
  if(videoGate.lastFreshAt===null||t-videoGate.lastFreshAt>850)videoFPS=0;
  cameraHealth=videoFrameHealth(videoGate,t,cameraStartedAt,!!video.paused,muted);
  const label=cameraHealth==='live'?'LIVE':cameraHealth==='unchanged'?'live · image unchanged':cameraHealth==='stalled'?'video frozen':cameraHealth==='paused'?'video paused':'starting video';
  $('camera-status').textContent=cameraLabel(activeFacing)+' · '+label;
  if(dock)$('live-dock-label').textContent=cameraHealth==='live'?'LIVE CAMERA':cameraHealth==='stalled'?'VIDEO FROZEN':cameraHealth==='paused'?'VIDEO PAUSED':'CAMERA';
  if((cameraHealth==='stalled'||cameraHealth==='paused')&&!selected&&t-lastTrackingMessage>1200){
   lastTrackingMessage=t;say('No live camera frames. '+(cameraError?cameraError+'. ':'')+'Tap Restart camera to reconnect the video stream.');
  }
 }
 $('fps').textContent=stream?videoFPS.toFixed(0)+' sampled · '+fps.toFixed(0)+' tracking FPS · '+Math.round(scanLatency)+' ms scan':'— FPS';$('pads-status').textContent=devices.length+' controller device'+(devices.length===1?'':'s');
 for(const k of SIDES){const tr=tracks[k],active=tr?.visible&&!tr.partial&&t-lastFrameAt<250;
  $(k+'-status').textContent=!stream?'Camera off':cameraHealth==='stalled'?'Video frozen':cameraHealth==='paused'?'Video paused':cameraHealth==='starting'?'Starting video':!settings[k]?mode==='tag'?'Searching for tag '+(k==='left'?'0':'1'):colorCounts[k]?'Color found · confirm':'Searching for color':active?(mode==='tag'?'Tracking tag '+tr.tagId:'Tracking '+Math.round(tr.confidence*100)+'%'):tr?.partial&&tr.visible?'Edge · estimated pose':lastSeen[k]?'Holding pose · reacquiring':'Marker lost';
  $(k+'-metrics').textContent=active?'X '+handScreenX(tr.x,activeFacing,alignment.flip).toFixed(2)+' · Y '+tr.y.toFixed(2)+' · speed '+tr.speed.toFixed(2)+' /s · depth '+relativeDepth(tr.area,neutral[k]).toFixed(2)+(mode==='tag'&&Number.isFinite(tr.roll)?' · angle '+Math.round(tr.roll*180/Math.PI)+'°':''):'Position — · Speed —';
  const label=k==='left'?'ZL':'ZR',el=$(k+'-trigger');el.textContent=!assignments[k]?label+' not mapped':!trigger.available[k]?label+' disconnected':trigger[k]?label+' pressed':label+' released';el.classList.toggle('pressed',trigger[k]&&active);
 }
 if($('arm-ai-status')){
  const n=SIDES.filter(k=>freshArm(armObservations[k],t)).length;
  const status=!stream||!poseToggle.checked?'AI arms off':poseTracker.mode==='loading'?'AI arms loading…':poseTracker.mode==='unavailable'||poseTracker.mode==='slow'?'AI unavailable · controller tracking on':n?('AI tracking '+n+'/2 arms · '+Math.round(poseTracker.latency)+' ms inference'):'AI searching · show shoulders and elbows';
  $('arm-ai-status').textContent=status;
 }
 if($('grab-map-status')){
  const b=objectButtons(devices,grabAssignments);
  $('grab-map-status').textContent='Left: '+(b.available.left?(b.left?'pressed':'ready'):'map ↓')+' · Right: '+(b.available.right?(b.right?'pressed':'ready'):'map X');
 }
 refreshCalibration();
}
function loop(t){
 t=performance.now();readPads(t);
 const poseSample=poseTracker.sample;
 armReferences=Object.fromEntries(SIDES.map(k=>[k,matchingMarker(armHistory[k],poseSample?.timestamp??-Infinity)]));
 armObservations=observedArms(poseSample,{facing:activeFacing,flip:alignment.flip,aspect:video.videoWidth/(video.videoHeight||1),markerRefs:armReferences});
 // Camera capture has its own timer; rendering cannot consume or gate frames.
 
 // The exact same calibrated tracking pipeline drives both the lab and optional room.
 if(t-previewAt>=80&&(!$('room-setup')||$('room-setup').open)&&!document.body.classList.contains('play-view')){
  previewAt=t;const bounds=hands.getBoundingClientRect();if(bounds.bottom>=0&&bounds.top<=window.innerHeight)renderHands(t);
 }updateUI(t);
 if(room){
  const corrected=correctTracks(tracks,imageRect),samples=stream?motionQueue.splice(0):[];
  if(!stream)motionQueue.length=0;
  room.update({tracks:corrected,samples,neutral,trigger,facing:activeFacing,horizontalFlip:alignment.flip,at:t,cameraOn:!!stream,devices,grabAssignments,armObservations,armReferences});
 }
 if(stream&&poseToggle?.checked&&poseTracker.mode==='compatibility')poseTracker.tick(performance.now(),null,true);
 animationId=requestAnimationFrame(loop);
}
$('copy').onclick=async()=>{
 const lines=['Gilla Joy-Con motion report','Arm AI: '+poseTracker.mode+' · '+SIDES.filter(k=>freshArm(armObservations[k],performance.now())).length+'/2 arms · '+Math.round(poseTracker.latency)+' ms','Tracker: '+(mode==='tag'?'AprilTag tag16h5 (0 left / 1 right)':'Color'), 'Camera: '+cameraLabel(activeFacing)+' · '+cameraHealth+' · '+videoFPS.toFixed(0)+' sampled FPS · '+fps.toFixed(0)+' tracking FPS · '+(scanWorker?'background scanner':'inline scanner')+' · '+Math.round(scanLatency)+' ms scan · '+scanSkips+' busy frames skipped','Video: '+video.videoWidth+'×'+video.videoHeight+' · ready '+video.readyState+' · paused '+!!video.paused+' · captured '+videoGate.accepted+' · duplicate polls '+videoGate.duplicates+' · decoded counter '+(decodedFrameCounter(video)??'unavailable')+' · media time '+Number(video.currentTime||0).toFixed(2)+(cameraError?' · '+cameraError:''),'Devices: '+devices.map(d=>d.id).join(' | '),checkPair(assignments,devices).text];
 for(const k of SIDES){const s=stats[k],a=assignments[k],tr=tracks[k];lines.push(k+': '+(settings[k]?'calibrated':'not calibrated')+' | '+(mode==='tag'?'tag seen ':'color candidates ')+colorCounts[k]+' | background rejected '+lastCandidates.filter(c=>c.family===k&&c.background).length+' | visible frames '+s.seen+'/'+s.frames+' | max speed '+s.max.toFixed(2)+' | currently '+(tr?.visible?(tr.partial?'edge estimate':'visible'):'holding / not visible')+' | trigger '+(a?a.id+' button '+a.button:'not mapped'));}
 const txt=lines.join('\n');const report=$('report');report.value=txt;report.hidden=false;
 try{await navigator.clipboard.writeText(txt);$('copy').textContent='Copied';}catch{report.focus();report.select();$('copy').textContent='Select and copy report';}
};
window.addEventListener('pagehide',()=>{stopCamera();cancelAnimationFrame(animationId);});window.addEventListener('pageshow',e=>{if(e.persisted)animationId=requestAnimationFrame(loop);});
animationId=requestAnimationFrame(loop);
refreshCalibration();
