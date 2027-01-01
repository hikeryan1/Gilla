import {createWalker,stepWalker,zoneAt,zoneKey,toggleDoor,stepDoors} from './facility-core.js?v=3';
import {LEVELS,createComplexFloor,getInteraction,interactionText,stepPower,togglePower,atElevator,LOGS} from './facility-expansion.js?v=4';
import {createFacilityAudio} from './facility-audio.js?v=4';
import {createFacilityView} from './facility-view.js?v=3';
import {readGamepads} from './controller-test-core.js';
import {matchingDevice,learnBinding,stickVector} from './joy-pad-core.js?v=3';
import {FACILITY_CONTROLS as controls,facilityBindings,facilityValue,mappingCandidates,applyFacilityBinding} from './facility-pad-core.js?v=2';
import {createRound,startRound,stepRound,timerText,sprintAllowed,buildNavigation,addHidingSpots,enterHiding,leaveHiding,deployDecoy} from './survival-core.js?v=1';
import {createWardenView,createHandView} from './survival-view.js?v=1';
import {attachGameFullscreen} from './fullscreen-core.js';
const $=id=>document.getElementById(id),el=$('facility'),panel=$('settings-panel'),keys=new Set();
const labels={leftX:'Left stick →',leftY:'Left stick ↑',rightX:'Right stick →',rightY:'Right stick ↑',push:'ZL · Sprint',climbLeft:'L · Flashlight',crouch:'B · Crouch',interact:'A · Interact',climbRight:'R · Noise decoy',grabRight:'X · Inventory'};
let saved={};try{saved=JSON.parse(localStorage.getItem('sector-zero-pad-v1')||localStorage.getItem('gilla-pad-v2')||'{}')||{};}catch{}
const save=()=>{try{localStorage.setItem('sector-zero-pad-v1',JSON.stringify(saved));}catch{}};
const poll=()=>{try{return readGamepads(navigator.getGamepads?.()||[]);}catch{return [];}};
const pressed=b=>!!b?.pressed||b?.value>=.65;
let mapping=null,baseline=[],previous=[],waitUntil=0,neutral=false,flashlight=true,lastFlash=false;
const rows={};
for(const c of controls){
 const row=document.createElement('div');row.className='map-row';const span=document.createElement('span'),label=document.createElement('b'),status=document.createElement('small'),button=document.createElement('button');
 label.textContent=labels[c.name];status.textContent='Waiting';span.append(label,status);button.textContent='Map';button.onclick=()=>{
  const ds=poll();if(!ds.length){$('map-status').textContent='Pair the Joy-Cons and press a button first.';return;}
  mapping=c;baseline=previous=ds;waitUntil=performance.now()+250;neutral=true;$('cancel-map').hidden=false;
  $('map-status').textContent='Release buttons and center the sticks, then '+(c.kind==='axis'?'move ':'press ')+labels[c.name]+'.';
 };row.append(span,button);$('map-list').append(row);rows[c.name]={status,button};
}
function cancelMap(){mapping=null;neutral=false;$('cancel-map').hidden=true;}
$('cancel-map').onclick=()=>{cancelMap();$('map-status').textContent='Mapping canceled.';};
$('reset-map').onclick=()=>{saved={};save();cancelMap();$('map-status').textContent='Default mappings restored.';};
function setFlash(v){flashlight=v;$('flashlight').setAttribute('aria-pressed',String(v));$('flashlight').innerHTML=(v?'Flashlight on':'Flashlight off')+' <kbd>L</kbd>';}
$('flashlight').onclick=()=>setFlash(!flashlight);
let movingTouch={x:0,y:0},lookingTouch={x:0,y:0},runTouch=false,crouchTouch=false;
function joystick(node,state){
 let pointer=null;
 const reset=()=>{pointer=null;state.x=state.y=0;node.firstElementChild.style.transform='translate(-50%,-50%)';};
 function move(e){if(pointer!==e.pointerId)return;const b=node.getBoundingClientRect(),radius=b.width*.35,dx=(e.clientX-b.left-b.width/2)/radius,dy=(e.clientY-b.top-b.height/2)/radius,n=Math.max(1,Math.hypot(dx,dy));state.x=dx/n;state.y=-dy/n;node.firstElementChild.style.transform='translate(calc(-50% + '+state.x*radius+'px),calc(-50% + '+(-state.y*radius)+'px))';}
 node.addEventListener('pointerdown',e=>{if(pointer!==null)return;pointer=e.pointerId;node.setPointerCapture(pointer);move(e);e.preventDefault();});
 node.addEventListener('pointermove',move);node.addEventListener('pointerup',reset);node.addEventListener('pointercancel',reset);node.addEventListener('lostpointercapture',reset);return reset;
}
const resetMove=joystick($('move-stick'),movingTouch),resetLook=joystick($('look-stick'),lookingTouch);
function hold(id,fn){const node=$(id);node.addEventListener('pointerdown',e=>{node.setPointerCapture(e.pointerId);fn(true);e.preventDefault();});for(const event of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(event,()=>fn(false));}
hold('touch-run',v=>runTouch=v);hold('touch-crouch',v=>crouchTouch=v);
function resetInputs(){keys.clear();resetMove();resetLook();runTouch=crouchTouch=false;}
let touchExplicit=false,autoHidden=false;const touch=$('touch-enabled');touch.checked=matchMedia('(pointer:coarse)').matches;function syncTouch(){$('touch-layer').hidden=!touch.checked;resetMove();resetLook();}touch.onchange=()=>{touchExplicit=true;syncTouch();};syncTouch();
function openSettings(show){if(show)closeDialog();panel.hidden=!show;resetInputs();if(!show)cancelMap();}
$('settings').onclick=()=>openSettings(panel.hidden);$('close-settings').onclick=()=>openSettings(false);
const newFloors=()=>new Map(LEVELS.map(l=>{const f=createComplexFloor(l.id);addHidingSpots(f);return [l.id,f];}));
let floors=newFloors(),layout=floors.get(1),walker=createWalker(layout),round=createRound(floors),target=null,dialog=null,choice=0,travel=null,feed=0,toastUntil=0,resetWorld=()=>{},beginGame=()=>{},showModeMenu=()=>{};
const navCache=new Map();
function gameMenu(){return ['ready','won','lost'].includes(round.phase);}
function currentTarget(){return getInteraction(layout,walker,2.45,i=>i.kind!=='hide'||round.phase==='active');}
function showRoundMenu(){
 const phase=round.phase;const result=$('round-result');
 $('round-title').textContent=phase==='won'?'YOU SURVIVED':phase==='lost'?'SIGNAL LOST':'SECTOR ZERO';
 $('round-description').textContent=phase==='won'?'You stayed out of the Warden’s reach for two minutes.':phase==='lost'?'The Warden found you. Try another route or use the ventilation ducts.':'The Warden is roaming the facility. Stay out of its sight for two minutes. Use doors, hiding places and the lift to move between levels.';
 result.hidden=phase==='ready';result.textContent=phase==='won'?'120 / 120 seconds':Math.floor(round.elapsed)+' / 120 seconds';
 $('start-survival').innerHTML=(phase==='ready'?'Start survival':'Play again')+' <kbd>A</kbd>';
 $('round-menu').hidden=false;$('survival-hud').hidden=true;$('round-cue').hidden=true;$('hide-mask').hidden=true;$('interaction-wrap').hidden=true;
 $('inventory').hidden=$('use-decoy').hidden=true;resetInputs();
}
function inventory(){
 if(round.phase!=='active'||gameMenu()||travel)return;
 if(dialog?.type==='inventory'){closeDialog();return;}
 showDialog('inventory','Inventory','Flashlight · '+(flashlight?'ON':'OFF')+'\nNoise emitters · '+round.decoys+' remaining',[
  {label:'Toggle flashlight',run:()=>{setFlash(!flashlight);closeDialog();inventory();}},
  {label:'Deploy noise emitter',run:()=>{closeDialog();useDecoy();}},
  {label:'Return to facility',run:closeDialog}
 ]);
}
function useDecoy(){if(round.phase!=='active'||travel||dialog||round.hidden)return;if(deployDecoy(round,layout,walker)){audio.decoy();toast('Noise emitter deployed');}else toast(round.decoys?'Find an open space for the emitter.':'No noise emitters remaining.');}
$('inventory').onclick=inventory;$('use-decoy').onclick=useDecoy;
$('start-survival').onclick=()=>beginGame('survival');$('start-explore').onclick=()=>beginGame('explore');$('mode-menu').onclick=()=>showModeMenu();

const audio=createFacilityAudio();
$('ambient').onchange=async()=>{try{await audio.setEnabled($('ambient').checked);}catch{$('ambient').checked=false;}};
document.addEventListener('visibilitychange',()=>audio.visibility(document.hidden));
function toast(text){$('toast').textContent=text;$('toast').hidden=false;toastUntil=performance.now()+3200;}
function closeDialog(){dialog=null;$('world-dialog').hidden=true;$('camera-banner').hidden=true;resetInputs();}
function refreshChoices(){
 const root=$('dialog-choices');root.replaceChildren();
 if(!dialog)return;
 dialog.options.forEach((option,i)=>{
  const btn=document.createElement('button');btn.type='button';btn.className='dialog-choice'+(i===choice?' selected':'');btn.textContent=option.label;btn.setAttribute('aria-pressed',String(i===choice));
  btn.onclick=()=>{choice=i;option.run();};root.append(btn);
 });
}
function showDialog(type,title,copy,options){
 dialog={type,options};choice=0;$('dialog-title').textContent=title;$('dialog-copy').textContent=copy;
 $('world-dialog').hidden=false;$('interaction-wrap').hidden=true;resetInputs();refreshChoices();
}
function choose(delta){if(!dialog?.options.length)return;choice=(choice+delta+dialog.options.length)%dialog.options.length;refreshChoices();}
function confirmChoice(){dialog?.options[choice]?.run();}
$('dialog-close').onclick=closeDialog;
function showCCTV(index=0){
 feed=(index+layout.cameras.length)%layout.cameras.length;
 const c=layout.cameras[feed],z=layout.cells.find(t=>t.zone===c.zone);
 showDialog('camera','Security surveillance',c.name+' · '+(z?zoneAt(z.x,z.z,layout).name:c.zone)+' · '+layout.spec.code,[
  {label:'Next camera →',run:()=>showCCTV(feed+1)},{label:'← Previous camera',run:()=>showCCTV(feed-1)},{label:'Return to facility',run:closeDialog}
 ]);
 $('camera-banner').hidden=false;$('feed-title').textContent=c.name+' / '+layout.spec.code;
}
function beginTravel(id){
 if(id===layout.level){closeDialog();return;}
 if(!atElevator(layout,walker)){toast('Step completely inside the lift.');return;}
 closeDialog();travel={id,elapsed:0};$('travel-title').textContent='LIFT IN TRANSIT';$('travel-detail').textContent=LEVELS.find(l=>l.id===id).code+' · '+LEVELS.find(l=>l.id===id).name;
 $('travel-overlay').hidden=false;$('travel-progress').style.width='0%';for(const d of layout.doors)if(d.lift)d.target=0;
 walker.vx=walker.vz=0;audio.lift();resetInputs();
}
function showLift(){showDialog('lift','Lift control',layout.spec.code+' · '+layout.spec.name,LEVELS.map(l=>({label:l.code+' — '+l.name+(l.id===layout.level?' (current)':''),run:()=>beginTravel(l.id)})));choice=layout.level-1;refreshChoices();}
function activate(){
 if(travel||!panel.hidden||gameMenu())return;
 if(dialog){confirmChoice();return;}
 if(round.hidden){leaveHiding(round,walker);resetInputs();return;}
 const i=currentTarget();if(!i)return;
 if(i.kind==='hide'){if(enterHiding(round,layout,walker,i,flashlight))resetInputs();return;}
 if(i.kind==='door'){if(toggleDoor(i.d,walker))audio.door();else toast('Move clear of the bulkhead before closing.');}
 else if(i.kind==='elevator'){if(atElevator(layout,walker))showLift();else toast('Step completely inside the lift.');}
 else if(i.kind==='security'&&layout.cameras.length)showCCTV(0);
 else if(i.kind==='breaker'){
  const show=()=>showDialog('breaker','Power distribution',layout.power.mode==='normal'?'Main power online. Auxiliary circuits ready.':'Emergency circuits active. Main power offline.',[
   {label:layout.power.mode==='normal'?'Switch to emergency power':'Restore main power',run:()=>{const mode=togglePower(layout);audio.power();toast(mode==='normal'?'Main distribution restored':'Emergency lighting active');show();}},
   {label:'Close panel',run:closeDialog}]);show();
 }else{
  const [title,copy]=LOGS[i.zone]??LOGS.L;showDialog('log',title,copy,[{label:'Close terminal',run:closeDialog}]);
 }
}
$('interaction').onclick=activate;
$('return-spawn').onclick=()=>{resetWorld();openSettings(false);closeDialog();};
window.addEventListener('keydown',e=>{
 if(['INPUT','SELECT','BUTTON','TEXTAREA'].includes(e.target.tagName)&&!panel.hidden)return;
 if(e.code==='Escape'){if(dialog){closeDialog();e.preventDefault();}else if(!panel.hidden)openSettings(false);return;}
 if(!panel.hidden||travel)return;
 if(gameMenu()){if(!e.repeat&&e.code==='Enter'){e.preventDefault();beginGame('survival');}else if(!e.repeat&&e.code==='KeyB'){beginGame('explore');}return;}
 if(dialog){
  if(['ArrowUp','ArrowDown','KeyW','KeyS','KeyE','Enter','KeyB','Escape'].includes(e.code))e.preventDefault();
  if(e.repeat)return;
  if(e.code==='ArrowUp'||e.code==='KeyW')choose(-1);else if(e.code==='ArrowDown'||e.code==='KeyS')choose(1);else if(e.code==='KeyE'||e.code==='Enter')confirmChoice();else if(e.code==='KeyB')closeDialog();return;
 }
 if(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight','KeyC','KeyF','KeyE','KeyI','KeyQ'].includes(e.code))e.preventDefault();
 if(e.code==='KeyF'&&!e.repeat)setFlash(!flashlight);if(e.code==='KeyE'&&!e.repeat)activate();if(e.code==='KeyI'&&!e.repeat)inventory();if(e.code==='KeyQ'&&!e.repeat)useDecoy();
 keys.add(e.code);
});
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',resetInputs);
document.addEventListener('visibilitychange',resetInputs);
const has=k=>Number(keys.has(k));
async function start(){
 const T=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;
 renderer.domElement.setAttribute('aria-label','First-person underground facility');el.prepend(renderer.domElement);
 let scene=new T.Scene();const camera=new T.PerspectiveCamera(72,1,.06,80);camera.rotation.order='YXZ';
 const viewOptions={anisotropy:Math.min(16,renderer.capabilities.getMaxAnisotropy())};
 let view=createFacilityView(T,scene,layout,viewOptions),warden=createWardenView(T,scene);const hands=createHandView(T);
 const disposeScene=sc=>{const geometries=new Set(),materials=new Set(),textures=new Set();sc.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);for(const value of Object.values(m))if(value?.isTexture)textures.add(value);}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer.renderLists.dispose();};
 function switchFloor(id,entrance=false){
  const next=floors.get(id);if(!next)return;
  if(next!==layout){disposeScene(scene);layout=next;scene=new T.Scene();view=createFacilityView(T,scene,layout,viewOptions);warden=createWardenView(T,scene);}
  walker=createWalker(layout);if(!entrance)Object.assign(walker,layout.elevator);for(const d of layout.doors)if(d.lift){d.target=1;d.open=1;}
  target=null;lastZone=null;
 }
 function resetGame(mode){
  closeDialog();travel=null;$('travel-overlay').hidden=true;floors=newFloors();round=createRound(floors,Date.now()>>>0);
  for(const [id,nav] of navCache)round.nav.set(id,{...nav,layout:floors.get(id)});
  if(mode==='survival'){if(!round.nav.has(1)){const nav=buildNavigation(floors.get(1));navCache.set(1,nav);round.nav.set(1,nav);}startRound(round);}
  else round.phase=mode==='explore'?'explore':'ready';
  switchFloor(1,true);lastPower=layout.power.mode;setFlash(true);resetInputs();$('round-menu').hidden=mode!=='ready';$('hide-mask').hidden=true;$('round-cue').hidden=true;
  $('survival-hud').hidden=round.phase!=='active';$('inventory').hidden=$('use-decoy').hidden=round.phase!=='active';if(mode==='ready')showRoundMenu();
 }
 beginGame=mode=>{const sound=$('sound-start').checked;$('ambient').checked=sound;audio.setEnabled(sound).catch(()=>{$('ambient').checked=false;});resetGame(mode);openSettings(false);};
 resetWorld=()=>resetGame(round.phase==='active'?'survival':round.phase==='explore'?'explore':'ready');
 showModeMenu=()=>{resetGame('ready');openSettings(false);};
 function resize(){const q=$('quality').value,dpr=window.devicePixelRatio||1,ratio=q==='low'?Math.min(dpr,.85):q==='high'?Math.min(2,Math.max(1.3,dpr)):Math.min(1.4,Math.max(1,dpr));renderer.setPixelRatio(ratio);renderer.setSize(el.clientWidth,el.clientHeight,false);camera.aspect=el.clientWidth/Math.max(1,el.clientHeight);camera.updateProjectionMatrix();hands.resize(camera.aspect);}
 window.addEventListener('resize',resize);new ResizeObserver(resize).observe(el);$('quality').onchange=resize;
 attachGameFullscreen({panel:el,button:$('fullscreen'),onResize:resize});resize();
 let drag=null;
 renderer.domElement.addEventListener('pointerdown',e=>{if(!panel.hidden||dialog||travel||gameMenu()||round.hidden)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);});
 renderer.domElement.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId||!panel.hidden||dialog||travel||gameMenu()||round.hidden)return;const sensitivity=Number($('sensitivity').value);walker.yaw-=(e.clientX-drag.x)*.004*sensitivity;walker.pitch=Math.max(-1.44,Math.min(1.44,walker.pitch-(e.clientY-drag.y)*.004*sensitivity));drag.x=e.clientX;drag.y=e.clientY;});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(event,()=>drag=null);
 let last=performance.now(),lastUI=-1e4,frame=0,lastZone=null,lastInteract=false,lastCancel=false,lastMenuAxis=0,lastPower='normal',lastFeedMode=false,lastInventory=false,lastDecoy=false,lastRoundPhase='',lastTimer='',lastCue='';
 function tick(now){
  const dt=Math.min(.25,Math.max(0,(now-last)/1000));last=now;const devices=poll();
  if(mapping){
   if(!devices.length){neutral=true;waitUntil=now+250;previous=baseline=[];}
   else if(neutral&&now>=waitUntil&&devices.every(d=>d.buttons.every(b=>!pressed(b)))){baseline=previous=devices;neutral=false;$('map-status').textContent='Now '+(mapping.kind==='axis'?'move ':'press ')+labels[mapping.name]+'.';}
   else if(!neutral){const current=facilityBindings(devices,saved),known=mappingCandidates(current,mapping.name);const b=learnBinding(mapping,baseline,previous,devices,known);if(b){applyFacilityBinding(saved,mapping.name,b,current);save();$('map-status').textContent=labels[mapping.name]+' mapped.';cancelMap();}}
  }
  const b=facilityBindings(devices,saved),values={};for(const c of controls)values[c.name]=facilityValue(matchingDevice(devices,b[c.name]),b[c.name]);
  const left=stickVector({available:!!b.leftX&&!!b.leftY,x:values.leftX,y:values.leftY},.17),right=stickVector({available:!!b.rightX&&!!b.rightY,x:values.rightX,y:values.rightY},.15);
  const paused=!panel.hidden||!!mapping||document.hidden||!!dialog||!!travel||gameMenu()||!!round.hidden,flash=!!values.climbLeft;
  const interact=!!values.interact,cancel=!!values.crouch,inv=!!values.grabRight,decoy=!!values.climbRight;
  if(!panel.hidden||mapping||document.hidden){lastInteract=interact;lastCancel=cancel;lastMenuAxis=0;}
  else if(gameMenu()){
   if(interact&&!lastInteract)beginGame('survival');else if(cancel&&!lastCancel)beginGame('explore');
  }else if(!travel){
   if(dialog){
    const axis=left.y>.55?-1:left.y<-.55?1:0;if(axis&&axis!==lastMenuAxis)choose(axis);lastMenuAxis=axis;
    if(cancel&&!lastCancel)closeDialog();else if(interact&&!lastInteract)confirmChoice();else if(inv&&!lastInventory&&dialog.type==='inventory')closeDialog();
   }else{
    if(interact&&!lastInteract)activate();
    if(inv&&!lastInventory)inventory();if(decoy&&!lastDecoy)useDecoy();
   }
   if(!dialog&&flash&&!lastFlash)setFlash(!flashlight);
  }
  lastInteract=interact;lastCancel=cancel;lastFlash=flash;lastInventory=inv;lastDecoy=decoy;
  if(!dialog)lastMenuAxis=0;
  const sensitivity=Number($('sensitivity').value);
  let distance=0,sprinting=false;
  if(paused||dialog||travel||round.hidden||gameMenu()){walker.vx=walker.vz=0;}else{
   const crouch=!!values.crouch||crouchTouch||keys.has('KeyC')||zoneKey(layout,walker.x,walker.z)==='V';
   sprinting=!crouch&&sprintAllowed(round,!!values.push||runTouch||keys.has('ShiftLeft')||keys.has('ShiftRight'));
   const input={x:left.x+movingTouch.x+has('KeyD')-has('KeyA'),forward:left.y+movingTouch.y+has('KeyW')-has('KeyS'),lookX:right.x+lookingTouch.x+has('ArrowRight')-has('ArrowLeft'),lookY:right.y+lookingTouch.y+has('ArrowUp')-has('ArrowDown'),sensitivity,sprint:sprinting,crouch};
   const steps=Math.max(1,Math.ceil(dt/.05));for(let i=0;i<steps;i++)distance+=stepWalker(layout,walker,input,dt/steps);
   if(zoneKey(layout,walker.x,walker.z)==='V')walker.eye=Math.min(walker.eye,1.02);
  }
  if(!document.hidden&&!mapping&&panel.hidden&&!gameMenu()){
   stepDoors(layout,walker,dt);
   if(!travel){
    const power=stepPower(layout,dt);if(power!==lastPower){lastPower=power;toast(power==='emergency'?'MAIN POWER LOST · Emergency lighting':'Main power restored');audio.power();}
    audio.update(dt,distance,walker,layout);
   }
   if(round.phase==='active'){
    stepRound(round,floors,walker,layout.level,dt,{sprinting,distance,flashlight,transit:!!travel});
    for(const [id,nav] of round.nav)if(!navCache.has(id))navCache.set(id,nav);
    audio.hunter(dt,walker,round.hunter,layout.level);
   }
   if(travel&&!gameMenu()){
    travel.elapsed+=dt;$('travel-progress').style.width=Math.min(100,travel.elapsed/1.6*100)+'%';
    if(travel.elapsed>=1.6){const id=travel.id;switchFloor(id);travel=null;lastPower=layout.power.mode;$('travel-overlay').hidden=true;toast(layout.spec.code+' · '+layout.spec.name);}
   }
  }
  if(round.phase!==lastRoundPhase){
   if(gameMenu()){closeDialog();travel=null;$('travel-overlay').hidden=true;showRoundMenu();}
   else $('round-menu').hidden=true;
   lastRoundPhase=round.phase;lastCue='';
  }
  if(round.phase==='active'){
   const timer=timerText(round.remaining);if(timer!==lastTimer){$('survival-time').textContent=timer;lastTimer=timer;}
   $('stamina-bar').style.width=round.stamina+'%';$('stamina-bar').classList.toggle('exhausted',round.exhausted);
   $('decoy-count').textContent=round.decoys+' noise emitter'+(round.decoys===1?'':'s');
   $('use-decoy').disabled=round.decoys===0||!!round.hidden;
   $('hide-mask').hidden=!round.hidden;
   $('round-cue').hidden=round.elapsed>round.cueUntil||!round.cue;
   if(round.cue!==lastCue){$('round-cue').textContent=round.cue;lastCue=round.cue;if(round.cue.includes('spotted')||round.cue.includes('remaining'))audio.signal();}
  }else {$('hide-mask').hidden=true;$('round-cue').hidden=true;}
  const feedMode=dialog?.type==='camera'&&layout.cameras.length;
  if(!!feedMode!==lastFeedMode){camera.fov=feedMode?83:72;camera.updateProjectionMatrix();lastFeedMode=!!feedMode;}
  if(feedMode){const c=layout.cameras[feed];camera.position.set(c.x,c.y,c.z);camera.lookAt(c.targetX,c.targetY,c.targetZ);}
  else {camera.position.set(walker.x,walker.eye+(!$('motion').checked&&distance>.001?Math.sin(walker.bob)*.022:0),walker.z);camera.rotation.set(walker.pitch,walker.yaw,0,'YXZ');}
  camera.updateMatrixWorld();
  view.update(camera,now/1000,feedMode?false:flashlight,layout.power.mode);warden.update(round,layout.level,now/1000);renderer.render(scene,camera);hands.update(now/1000,Math.hypot(walker.vx,walker.vz),sprinting,flashlight,!feedMode&&!gameMenu()&&!travel&&!round.hidden,$('motion').checked);hands.render(renderer);
  const zone=zoneAt(walker.x,walker.z,layout);if(zone&&zone!==lastZone){$('zone-title').textContent=zone.name;$('zone-code').textContent=zone.code;lastZone=zone;}
  $('floor-code').textContent=layout.spec.code+' · '+(layout.power.mode==='normal'?'MAIN DISTRIBUTION':'EMERGENCY POWER');
  if(round.hidden&&round.phase==='active'&&!dialog&&panel.hidden){$('interaction-wrap').hidden=false;$('interaction-label').textContent='Leave hiding place';}else if(!paused&&!dialog&&!travel&&!gameMenu()){target=currentTarget();$('interaction-wrap').hidden=!target;if(target)$('interaction-label').textContent=target.kind==='hide'?'Hide '+(target.style==='locker'?'in locker':target.style==='under desk'?'under furniture':'behind storage'):interactionText(target);}else $('interaction-wrap').hidden=true;
  if(now>toastUntil)$('toast').hidden=true;
  if(now-lastUI>250){
   const ready=!!b.leftX&&!!b.leftY&&!!b.rightX&&!!b.rightY;
   if(ready&&!touchExplicit&&!autoHidden){autoHidden=true;touch.checked=false;syncTouch();}else if(!ready&&autoHidden&&!touchExplicit){autoHidden=false;touch.checked=matchMedia('(pointer:coarse)').matches;syncTouch();}
   $('controller-status').textContent=ready?'Joy-Cons ready':devices.length?'Controller detected · map missing sticks':'Joy-Cons: press a button to connect';
   for(const c of controls){const row=rows[c.name],bind=b[c.name];row.status.textContent=bind?(c.kind==='axis'?'Axis '+bind.index+' · '+values[c.name].toFixed(2):'Button '+bind.index+(values[c.name]?' · pressed':'')):'Not mapped';row.button.disabled=!!mapping;row.button.textContent=mapping?.name===c.name?'Mapping…':'Map';}
   lastUI=now;
  }
  previous=devices;frame=requestAnimationFrame(tick);
 }
 $('loading').hidden=true;showRoundMenu();frame=requestAnimationFrame(tick);
 window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);resetInputs();});
 window.addEventListener('pageshow',e=>{if(e.persisted){last=performance.now();frame=requestAnimationFrame(tick);}});
}
start().catch(e=>{console.error(e);$('loading').querySelector('strong').textContent='FACILITY NOT LOADED';$('loading').querySelector('span').textContent='Reload the page with WebGL enabled and an internet connection.';});
