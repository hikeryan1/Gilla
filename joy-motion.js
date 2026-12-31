import {sampleMarker,compatible,updateTrack,relativeDepth,mappedTriggers,clamp,cameraConstraints,oppositeFacing,projectedX} from './joy-motion-core.js';
import {createColorScanner,createIdentityState,clearIdentity,identifyController,automaticTriggerAssignments,createQuickAcquire,quickAcquire,controllerCandidates,tappedController,rejectEdgeComponents} from './joy-identity-core.js?v=3';
import {createScanMailbox,resetScanMailbox,beginScan,acceptScan,scanTimedOut} from './joy-scan-core.js';
import {readGamepads,inputChanges,identify,checkPair} from './controller-test-core.js';
const $=id=>document.getElementById(id),video=$('video'),preview=$('preview'),pctx=preview.getContext('2d',{willReadFrequently:true}),hands=$('hands'),hctx=hands.getContext('2d');
const W=320,H=240,SIDES=['left','right'],COLORS={left:'#71bbf3',right:'#ff9b86'};
let scan=createColorScanner(W,H);const identity=createIdentityState(),mail=createScanMailbox();
let scanWorker=null,framePump=null,workerUnavailable=false,lastPumpAt=0,workerDrops=0;
let auto=null,quick=createQuickAcquire(),lastSetupMessage=0,lastTrackingMessage=0,lastCandidates=[],colorCounts={left:0,right:0};
let room=null,previewAt=0;
if($('room-view'))import('./joy-room.js?v=10').then(m=>m.createJoyRoom()).then(value=>{room=value;}).catch(error=>{console.warn('Room unavailable',error);const el=$('room-load');if(el&&!el.hidden)el.textContent='The 3D room could not load. Camera tracking is still available below.';const menu=$('relay-menu-copy');if(menu)menu.textContent='The 3D station could not load. Try reloading in Safari, or open the practice room.';});
let imageRect={x:0,y:0,w:1,h:1},motionQueue=[];
const correctTracks=(source,rect)=>Object.fromEntries(SIDES.map(k=>{const a=source[k];return [k,a?{...a,x:clamp((a.x-rect.x)/rect.w,0,1),y:clamp((a.y-rect.y)/rect.h,0,1)}:null];}));
let facing="user",activeFacing="user",stream=null,starting=false,requestId=0,frame=null,lastVideoTime=-1,lastFrameAt=0,settings={left:null,right:null},tracks={left:null,right:null},lastSeen={left:null,right:null},neutral={left:0,right:0},selected=null,assignments={},devices=[],mapSide=null,mapUntil=0,stats={left:{seen:0,frames:0,max:0},right:{seen:0,frames:0,max:0}},fps=0,frameCount=0,fpsAt=0,prevUI=0,trigger={left:false,right:false,available:{}},animationId=0;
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
const cameraLabel=f=>f==='environment'?'Rear camera':'Front camera';
function refreshCameraButton(){
 $('switch-camera').textContent=facing==='environment'?'Use front camera':'Use rear camera';
 $('switch-camera').disabled=starting;
 $('switch-camera').setAttribute('aria-label', facing==='environment'?'Switch to front camera':'Switch to rear camera');
}
function stopFramePump(){
 if(framePump!==null){video.cancelVideoFrameCallback?.(framePump);framePump=null;}
}
function resetScanner(){
 resetScanMailbox(mail);scanWorker?.terminate();scanWorker=null;workerDrops=0;scan=createColorScanner(W,H);
 if(!stream||workerUnavailable||typeof Worker!=='function')return;
 try{
  const w=new Worker(new URL('./joy-scan-worker.js?v=2',import.meta.url),{type:'module'});scanWorker=w;
  w.onmessage=e=>{
   if(w!==scanWorker||!stream)return;
   if(!acceptScan(mail,e.data,performance.now())){
    if(++workerDrops>=2){workerUnavailable=true;resetScanner();}
    return;
   }
   workerDrops=0;applyCandidates(e.data.candidates,e.data.stamp,e.data.rect);
  };
  w.onerror=()=>{if(w===scanWorker){workerUnavailable=true;resetScanner();}};
 }catch{workerUnavailable=true;scanWorker=null;}
}
function startFramePump(){
 stopFramePump();lastPumpAt=performance.now();if(typeof video.requestVideoFrameCallback!=='function')return;
 const id=requestId;
 const each=(now,metadata)=>{
  framePump=null;if(!stream||requestId!==id)return;
  lastPumpAt=now;try{drawPreview(now,metadata?.mediaTime);}finally{if(stream&&requestId===id)framePump=video.requestVideoFrameCallback(each);}
 };
 framePump=video.requestVideoFrameCallback(each);
}
function resetMarkerCalibration(){
 resetScanner();auto=null;quick=createQuickAcquire();lastCandidates=[];colorCounts={left:0,right:0};lastFrameAt=0;lastTrackingMessage=0;for(const side of SIDES)clearIdentity(identity,side);
 settings={left:null,right:null};motionQueue=[];tracks={left:null,right:null};lastSeen={left:null,right:null};neutral={left:0,right:0};stats={left:{seen:0,frames:0,max:0},right:{seen:0,frames:0,max:0}};selected=null;refreshCalibration();
}
function beginAutoCalibration(){
 resetMarkerCalibration();auto=true;
 say('Automatic tracking is on. Keep both controllers in view. Hold ZL or ZR and gently move that controller if it is not found.');
}
function refreshCalibration(){
 if($('auto-calibrate'))$('auto-calibrate').disabled=!stream;

 for(const side of SIDES){$('cal-'+side).disabled=!stream;$('cal-'+side).classList.toggle('selected',selected===side);}
 $('neutral').disabled=!stream||!SIDES.every(k=>tracks[k]?.visible);
}
function stopCamera(){
 stopFramePump();resetScanMailbox(mail);scanWorker?.terminate();scanWorker=null;
 requestId++;starting=false;stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;frame=null;selected=null;auto=null;motionQueue=[];tracks={left:null,right:null};lastSeen={left:null,right:null};lastFrameAt=0;lastVideoTime=-1;fps=0;
 $('start').disabled=false;$('stop').disabled=true;$('cover').hidden=false;$('camera-status').textContent=cameraLabel(facing)+' selected · off';refreshCameraButton();pctx.clearRect(0,0,W,H);say('Start the camera to track controllers automatically.');refreshCalibration();
}
async function startCamera(){
 if(starting||stream)return;starting=true;const id=++requestId;refreshCameraButton();
 $('start').disabled=true;$('stop').disabled=false;$('camera-status').textContent='Requesting '+cameraLabel(facing).toLowerCase()+'…';
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera unavailable in this browser. Open the HTTPS page directly in Safari.');
  const s=await navigator.mediaDevices.getUserMedia(cameraConstraints(facing));
  if(id!==requestId){s.getTracks().forEach(t=>t.stop());return;}
  stream=s;activeFacing=s.getVideoTracks()[0]?.getSettings?.().facingMode||facing;video.srcObject=s;await video.play();if(id!==requestId)return;
  s.getVideoTracks().forEach(t=>t.addEventListener('ended',()=>{if(stream===s){stopCamera();say('Camera disconnected. Start it again.');}}));
  $('cover').hidden=true;$('camera-status').textContent=cameraLabel(activeFacing)+' on';beginAutoCalibration();lastVideoTime=-1;fpsAt=performance.now();frameCount=0;refreshCalibration();startFramePump();
 }catch(e){if(id===requestId){stopCamera();say(facing==='environment'&&(e?.name==='OverconstrainedError'||e?.name==='NotFoundError')?'Rear camera not available. Switch back to the front camera and try again.':(e?.message||'Camera permission was not granted.'));$('camera-status').textContent=cameraLabel(facing)+' unavailable';}}
 finally{if(id===requestId){starting=false;refreshCameraButton();}}
}
$('start').onclick=startCamera;$('stop').onclick=stopCamera;
$('reset').onclick=()=>{if(stream)beginAutoCalibration();else{resetMarkerCalibration();say('Start camera for automatic calibration.');}};
if($('auto-calibrate'))$('auto-calibrate').onclick=()=>{if(stream)beginAutoCalibration();};
$('switch-camera').onclick=()=>{
 if(starting)return;
 const restart=!!stream;stopCamera();facing=oppositeFacing(facing);activeFacing=facing;resetMarkerCalibration();refreshCameraButton();
 $('camera-status').textContent=cameraLabel(facing)+' selected · off';
 say(cameraLabel(facing)+' selected. Tracking restarts automatically.');
 if(restart)startCamera();
};
SIDES.forEach(side=>{$('cal-'+side).onclick=()=>{selected=side;refreshCalibration();say('Tap a solid, bright color on your '+side+' controller in the camera preview.');};$('map-'+side).onclick=()=>{mapSide=side;mapUntil=performance.now()+10000;$('mapping-message').textContent='Release the triggers, then press '+(side==='left'?'ZL':'ZR')+' within 10 seconds.';};});
preview.addEventListener('pointerdown',e=>{
 if(!selected||!frame)return;const rect=preview.getBoundingClientRect(),side=selected,x=(e.clientX-rect.left)/rect.width*W,y=(e.clientY-rect.top)/rect.height*H,m=tappedController(lastCandidates,x/W,y/H)??sampleMarker(frame.data,W,H,x,y),other=side==='left'?'right':'left';
 if(!m){say('Choose a solid, bright color patch. A gray, dark, or tiny patch cannot be tracked reliably.');return;}
 if(!compatible(m,settings[other])){say('These two colors are too similar. Use distinct bright colors, then try again.');return;}
 settings[side]=m;clearIdentity(identity,side);tracks[side]=null;lastSeen[side]=null;neutral[side]=0;stats[side]={seen:0,frames:0,max:0};selected=null;refreshCalibration();say(settings[other]?'Both colors calibrated. Move one hand at a time and watch the virtual hands.':'Now calibrate the other controller.');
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
  trigger=mappedTriggers(devices,assignments);
  if(!mapSide&&devices.length&&(!trigger.available.left||!trigger.available.right)&&t-lastSetupMessage>3500){
   const side=!trigger.available.left?'left':'right';lastSetupMessage=t;
   $('mapping-message').textContent='Unknown controller layout. Tap Map '+(side==='left'?'ZL':'ZR')+' once to identify its trigger.';
  }
 }catch(e){devices=[];trigger=mappedTriggers([],assignments);}
}
function drawPreview(t,mediaTime=video.currentTime){
 if(!stream||video.readyState<2||mediaTime===lastVideoTime)return;
 if(scanWorker&&mail.pending){
  if(!scanTimedOut(mail,t))return;
  // A stalled worker is never allowed to accumulate a frame backlog.
  workerUnavailable=true;resetScanner();
 }
 lastVideoTime=mediaTime;
 // Fit the complete camera image into the tracking frame, without cropping.
 const vw=video.videoWidth||W,vh=video.videoHeight||H,scale=Math.min(W/vw,H/vh),dw=vw*scale,dh=vh*scale;
 pctx.fillStyle='#080e0b';pctx.fillRect(0,0,W,H);pctx.drawImage(video,(W-dw)/2,(H-dh)/2,dw,dh);frame=pctx.getImageData(0,0,W,H);
 const rect={x:(W-dw)/2/W,y:(H-dh)/2/H,w:dw/W,h:dh/H};
 if(scanWorker){
  try{
   const ticket=beginScan(mail,t),rgba=frame.data.slice().buffer;
   scanWorker.postMessage({...ticket,width:W,height:H,rect,rgba},[rgba]);return;
  }catch{workerUnavailable=true;resetScanner();}
 }
 applyCandidates(rejectEdgeComponents(scan(frame.data),rect),t,rect);
}
function applyCandidates(candidates,t,rect){
 imageRect=rect;lastFrameAt=t;lastCandidates=candidates;for(const k of SIDES)colorCounts[k]=controllerCandidates(k,candidates).length;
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
 const detections={};for(const side of SIDES)detections[side]=identifyController(identity,side,settings[side],candidates,t);
 for(const side of SIDES){
  tracks[side]=updateTrack(tracks[side],detections[side],t);
  const track=tracks[side];if(settings[side])stats[side].frames++;
  if(track?.visible){lastSeen[side]=track;stats[side].seen++;stats[side].max=Math.max(stats[side].max,track.speed);
   if(!neutral[side])neutral[side]=track.area;const b=track.box;
   pctx.strokeStyle=COLORS[side];pctx.lineWidth=2;pctx.strokeRect(b.x*W,b.y*H,b.w*W,b.h*H);pctx.beginPath();pctx.arc(track.x*W,track.y*H,4,0,2*Math.PI);pctx.stroke();
   pctx.fillStyle=COLORS[side];pctx.font='bold 11px system-ui';pctx.fillText(side==='left'?'L':'R',clamp(b.x*W,2,W-12),Math.max(12,b.y*H-4));
  }
 }
 // Preserve each accepted camera observation until the next game frame.
 // One tiny, bounded queue; no images or video are retained.
 if(room){motionQueue.push({at:t,tracks:correctTracks(tracks,rect),trigger:{left:trigger.left,right:trigger.right,available:{...trigger.available}}});if(motionQueue.length>6)motionQueue.shift();}
 frameCount++;if(t-fpsAt>=900){fps=frameCount*1000/(t-fpsAt);frameCount=0;fpsAt=t;}
}
function armLine(ctx,points,color,width){ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=width+3;ctx.strokeStyle='#101a16';ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();}
function renderHands(t){
 const c=hctx,w=hands.width,h=hands.height;
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#24382f');g.addColorStop(1,'#102019');c.fillStyle=g;c.fillRect(0,0,w,h);
 c.strokeStyle='#344b3e';c.lineWidth=1;for(let i=1;i<8;i++){c.beginPath();c.moveTo(i*w/8,0);c.lineTo(i*w/8,h);c.stroke();}for(let i=1;i<6;i++){c.beginPath();c.moveTo(0,i*h/6);c.lineTo(w,i*h/6);c.stroke();}
 c.font='13px system-ui';c.fillStyle='#a9bbae';c.fillText('Camera-relative hand projection',16,24);
 const visible=SIDES.filter(k=>(tracks[k]?.visible&&t-lastFrameAt<250)||lastSeen[k]&&t-lastSeen[k].t<900);
 for(const side of visible.sort((a,b)=>relativeDepth((tracks[b]?.visible?tracks[b]:lastSeen[b]).area,neutral[b])-relativeDepth((tracks[a]?.visible?tracks[a]:lastSeen[a]).area,neutral[a]))){
  const tr=tracks[side]?.visible?tracks[side]:lastSeen[side];c.globalAlpha=tracks[side]?.visible?1:.50;const depth=relativeDepth(tr.area,neutral[side]),scale=clamp(1/depth,.65,1.55);
  // Mirror the front-facing projection; keep rear camera coordinates unmirrored.
  const wrist=[projectedX(tr.x,activeFacing)*w,clamp(tr.y*h,30,h-28)],shoulder=[side==='left'?w*.22:w*.78,h+14],dx=wrist[0]-shoulder[0],dy=wrist[1]-shoulder[1],len=Math.max(1,Math.hypot(dx,dy));
  const bend=Math.min(50,len*.2)*(side==='left'?-1:1),elbow=[shoulder[0]+dx*.52+(-dy/len)*bend,shoulder[1]+dy*.52+(dx/len)*bend];
  armLine(c,[shoulder,elbow,wrist],COLORS[side],19*scale);
  c.save();c.translate(...wrist);c.rotate(Math.atan2(dy,dx)+Math.PI/2);c.fillStyle=trigger[side]?'#e4f6ac':COLORS[side];c.strokeStyle='#111d18';c.lineWidth=3;
  c.beginPath();if(c.roundRect)c.roundRect(-15*scale,-25*scale,30*scale,42*scale,9*scale);else c.rect(-15*scale,-25*scale,30*scale,42*scale);c.fill();c.stroke();c.restore();
  c.fillStyle='#f1f5e9';c.font='bold 14px system-ui';c.fillText(side==='left'?'L':'R',wrist[0]+18,wrist[1]-16);
 }
 c.globalAlpha=1;if(!visible.length){c.fillStyle='#c6d3c5';c.font='16px system-ui';c.textAlign='center';c.fillText('Searching for controllers…',w/2,h/2);c.textAlign='start';}
}
function updateUI(t){
 if(t-prevUI<100)return;prevUI=t;
 if(stream&&t-lastFrameAt>250&&lastFrameAt){for(const k of SIDES)tracks[k]=updateTrack(tracks[k],null,t);fps=0;}
 if(stream&&t-lastPumpAt>1000&&(!lastFrameAt||t-lastFrameAt>1000)&&!selected&&t-lastTrackingMessage>1200){
  lastTrackingMessage=t;say('Camera is on, but no fresh tracking frames are arriving. Try restarting tracking or switching cameras.');
 }
 $('fps').textContent=stream?fps.toFixed(0)+' FPS':'— FPS';$('pads-status').textContent=devices.length+' controller device'+(devices.length===1?'':'s');
 for(const k of SIDES){const tr=tracks[k],active=tr?.visible&&t-lastFrameAt<250;
  $(k+'-status').textContent=!stream?'Camera off':!settings[k]?colorCounts[k]?'Color found · confirm':'Searching for color':active?'Tracking '+Math.round(tr.confidence*100)+'%':lastSeen[k]&&t-lastSeen[k].t<900?'Holding pose · no movement':'Marker lost';
  $(k+'-metrics').textContent=active?'X '+projectedX(tr.x,activeFacing).toFixed(2)+' · Y '+tr.y.toFixed(2)+' · speed '+tr.speed.toFixed(2)+' /s · depth '+relativeDepth(tr.area,neutral[k]).toFixed(2):'Position — · Speed —';
  const label=k==='left'?'ZL':'ZR',el=$(k+'-trigger');el.textContent=!assignments[k]?label+' not mapped':!trigger.available[k]?label+' disconnected':trigger[k]?label+' pressed':label+' released';el.classList.toggle('pressed',trigger[k]&&active);
 }
 refreshCalibration();
}
function loop(t){
 readPads(t);
 // Some Safari versions suspend video-frame callbacks on hidden video.
 // A rAF watchdog keeps processing advancing frames rather than searching forever.
 if(stream&&(framePump===null||t-lastPumpAt>180))drawPreview(t);
 // The exact same calibrated tracking pipeline drives both the lab and optional room.
 if(t-previewAt>=80&&(!$('room-setup')||$('room-setup').open)&&!document.body.classList.contains('play-view')){
  previewAt=t;const bounds=hands.getBoundingClientRect();if(bounds.bottom>=0&&bounds.top<=window.innerHeight)renderHands(t);
 }updateUI(t);
 if(room){
  const corrected=correctTracks(tracks,imageRect),samples=stream?motionQueue.splice(0):[];
  if(!stream)motionQueue.length=0;
  room.update({tracks:corrected,samples,neutral,trigger,facing:activeFacing,at:t,cameraOn:!!stream,devices});
 }
 animationId=requestAnimationFrame(loop);
}
$('copy').onclick=async()=>{
 const lines=['Gilla Joy-Con motion report','Camera: '+cameraLabel(activeFacing)+' · '+(stream?'on':'off')+' · '+fps.toFixed(0)+' FPS · '+(scanWorker?'background scanner':'inline scanner'),'Devices: '+devices.map(d=>d.id).join(' | '),checkPair(assignments,devices).text];
 for(const k of SIDES){const s=stats[k],a=assignments[k],tr=tracks[k];lines.push(k+': '+(settings[k]?'calibrated':'not calibrated')+' | color candidates '+colorCounts[k]+' | visible frames '+s.seen+'/'+s.frames+' | max speed '+s.max.toFixed(2)+' | currently '+(tr?.visible?'visible':'not visible')+' | trigger '+(a?a.id+' button '+a.button:'not mapped'));}
 const txt=lines.join('\n');const report=$('report');report.value=txt;report.hidden=false;
 try{await navigator.clipboard.writeText(txt);$('copy').textContent='Copied';}catch{report.focus();report.select();$('copy').textContent='Select and copy report';}
};
window.addEventListener('pagehide',()=>{stopCamera();cancelAnimationFrame(animationId);});window.addEventListener('pageshow',e=>{if(e.persisted)animationId=requestAnimationFrame(loop);});
animationId=requestAnimationFrame(loop);
