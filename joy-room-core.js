// Camera-relative wrist targets and sample-timed, trigger-gated locomotion.
import {clamp,relativeDepth} from './joy-motion-core.js?v=3';
import {createButtonPush,clearButtonPush,updateButtonIntent,readyWrist,smoothstep,mixWrist,CHORD_WINDOW} from './joy-button-push-core.js?v=6';
import {createWallClimb,stepWallClimb} from './joy-wall-climb-core.js?v=50';
import {createVisualMemory,updateVisualMemory,handScreenX,sideX,bodyTrackedWrist,constrainTrackedWrist} from './joy-arm-visual-core.js?v=3';
export const ROOM={minX:-6.5,maxX:6.5,minZ:-8.5,maxZ:8.5,eye:1.42,maxClimb:3.02};
const SIDES=['left','right'];
const v=(x=0,y=0,z=0)=>({x,y,z});
const norm=a=>Math.hypot(a.x,a.y,a.z);
export const restHand=side=>({x:side==='left'?-.40:.40,y:.80,z:-.66,t:-Infinity});
export function localHand(track,baseline,facing='user',horizontalFlip=false){
 if(!track?.visible||track.partial||!Number.isFinite(track.x)||!Number.isFinite(track.y)||!Number.isFinite(track.area)||track.area<=0)return null;
 const depth=relativeDepth(track.area,baseline),depthSign=facing==='environment'?1:-1;
 const reach=clamp(.85+(depth-1)*.78*depthSign,.35,1.45);
 return {x:(handScreenX(track.x,facing,horizontalFlip)-.5)*1.85,y:ROOM.eye+(.5-track.y)*1.38,z:-reach,t:track.t,tag:Number.isInteger(track.tagId),...(Number.isFinite(track.relativeRoll)?{roll:track.relativeRoll*(facing==='user'?-1:1)*(horizontalFlip?-1:1)}:{})};
}
// Match the actual viewport projection. Camera pitch moves the measured wrist
// ray, not the shoulder, and never changes the motion classifier.
export function visualWrist(hand,{aspect=1.6,pitch=0,fov=77}={}){
 const half=Math.tan(fov*Math.PI/360),depth=-hand.z;
 const x=hand.x/1.85*2*half*depth*clamp(aspect,.55,2.6);
 const y=(hand.y-ROOM.eye)/1.38*2*half*depth;
 const c=Math.cos(pitch),s=Math.sin(pitch);
 return v(x,ROOM.eye+y*c+depth*s,y*s-depth*c);
}
export function rotateLocal(p,yaw){const c=Math.cos(yaw),s=Math.sin(yaw);return v(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);}
export function handWorld(pos,local,yaw){const r=rotateLocal(local,yaw);return v(pos.x+r.x,pos.y+r.y,pos.z+r.z);}
// Trigger extension preserves wrist direction but stretches only the selected arm.
export function extendedWrist(shoulder,target,length,amount=1){
 const d=v(target.x-shoulder.x,target.y-shoulder.y,target.z-shoulder.z);
 const n=norm(d),reach=Math.min(n,length-.001);
 const axis=n>.02?v(d.x/n,d.y/n,d.z/n):v(0,-.6,-.8);
 const extension=clamp(amount,0,1),extended=reach+(length-.003-reach)*extension;
 return v(shoulder.x+axis.x*extended,shoulder.y+axis.y*extended,shoulder.z+axis.z*extended);
}
export function createRoomState(){return {
 pos:v(0,0,3.5),velocity:v(),hands:{left:null,right:null},
 liveWrists:{left:null,right:null},visualHands:{left:restHand('left'),right:restHand('right')},visualMemory:{left:createVisualMemory(),right:createVisualMemory()},horizontalFlip:false,lastVisible:{left:-Infinity,right:-Infinity},
 buttonPush:createButtonPush(),wallClimb:createWallClimb(),contacts:{left:null,right:null},recentGrip:{left:null,right:null},extension:{left:0,right:0},travel:0,climbing:false,
 hop:null,hopCount:0,jump:{active:false,buttonReady:false,previous:false,assistPrevious:false,buffer:0,peak:null,gripBlocked:{left:false,right:false}},motion:{source:null,sides:[],cooldown:0,assistPlant:null,assistTime:0,assistSide:'right'},anchors:{left:null,right:null}
};}
export function resetRoom(s){Object.assign(s,createRoomState());}
export function startAtClimbingWall(s){resetRoom(s);s.pos.z=ROOM.minZ+.93;}
// Original contact-driven simulation. No scheduled travel distance, queued hop
// or forced camera bounce: observable sample deltas add momentum, then
// velocities, gravity, ground friction and collision determine the trajectory.
export const MOTION={gravity:11.5,maxSpeed:8.4,maxHeight:.42,armReach:1.445,groundDrag:18,airDrag:1.05};
const dead=(value,threshold)=>Math.abs(value)<threshold?0:value-Math.sign(value)*threshold;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
function boundPosition(p){p.x=clamp(p.x,ROOM.minX+.32,ROOM.maxX-.32);p.z=clamp(p.z,ROOM.minZ+.32,ROOM.maxZ-.32);p.y=clamp(p.y,0,ROOM.maxClimb);return p;}
const shoulder=(s,k,yaw,scale=1)=>handWorld(s.pos,{x:(k==='left'?-.31:.31)*scale,y:1.13*scale,z:.06*scale},yaw);
function floorAnchor(s,k,hand,yaw,environment){
 const scale=environment?.bodyScale??1,armReach=MOTION.armReach*scale,sh=shoulder(s,k,yaw,scale),wanted=handWorld(s.pos,{...hand,x:sideX(hand.x,k)*scale,y:hand.y*scale,z:hand.z*scale},yaw),dy=sh.y-.058;
 if(dy>=armReach-.025)return null;
 const radius=Math.sqrt(Math.max(0,(armReach-.045)**2-dy**2));
 const dx=wanted.x-sh.x,dz=wanted.z-sh.z,n=Math.hypot(dx,dz),reach=Math.min(radius,n,.79*scale);
 let p={x:sh.x+dx/Math.max(.001,n)*reach,y:.058,z:sh.z+dz/Math.max(.001,n)*reach};
 if(environment?.resolveFloorHand){p=environment.resolveFloorHand(s.pos,p,sh,armReach);if(!p)return null;}
 else if(environment?.resolveHand)p=environment.resolveHand(s.pos,p);
 else p={x:clamp(p.x,ROOM.minX+.085,ROOM.maxX-.085),y:p.y,z:clamp(p.z,ROOM.minZ+.085,ROOM.maxZ-.085)};
 if(distance(sh,p)>armReach)return null;
 return {point:p,normal:v(0,1,0),type:'floor',...(environment?.resolveFloorHand?{surfaceLocked:true}:{})};
}
function practiceWall(s,hand,yaw){
 const p=s.pos,h=handWorld(p,hand,yaw),dy=clamp(h.y,.20,4.25),dx=h.x-p.x,dz=h.z-p.z;
 const panel=Math.abs(p.x)<2.6&&p.z<ROOM.minZ+1.42&&Math.cos(yaw)>.42;
 if(panel)return {type:'wall',point:v(clamp(h.x,-2.13,2.13),dy,ROOM.minZ+.10),normal:v(0,0,1),climb:true};
 const hits=[];
 for(const [axis,value,normal] of [['x',ROOM.minX+.09,v(1,0,0)],['x',ROOM.maxX-.09,v(-1,0,0)],['z',ROOM.minZ+.09,v(0,0,1)],['z',ROOM.maxZ-.09,v(0,0,-1)]]){
  const d=axis==='x'?dx:dz;if(Math.abs(d)<.01)continue;
  const t=(value-p[axis])/d;if(t<=0||t>1.23)continue;
  const a=v(p.x+dx*t,dy,p.z+dz*t);
  if(a.x<ROOM.minX+.04||a.x>ROOM.maxX-.04||a.z<ROOM.minZ+.04||a.z>ROOM.maxZ-.04)continue;
  hits.push({type:'wall',point:a,normal,climb:false,t});
 }
 return hits.sort((a,b)=>a.t-b.t)[0]??null;
}
function wallContact(s,hand,yaw,environment){return environment?environment.wallContact?.(s,hand,yaw)??null:practiceWall(s,hand,yaw);}
function newContact(hand,wall){return {type:wall?.type??'floor',wall,last:{...hand},start:{...hand},peak:hand.y,low:hand.y,frames:0,phase:'ready',anchor:null,activeAt:hand.t};}
function resetStroke(c,hand){c.start={...hand};c.peak=hand.y;c.frames=0;c.low=hand.y;c.phase='ready';c.anchor=null;c.activeAt=hand.t;}
function spend(c,hand){c.phase='spent';c.anchor=null;c.low=Math.min(c.low,hand.y);}
function validAnchor(s,k,c,yaw,scale=1){
 if(!c.anchor||distance(shoulder(s,k,yaw,scale),c.anchor.point)>=MOTION.armReach*scale)return false;
 const local=rotateLocal({x:c.anchor.point.x-s.pos.x,y:c.anchor.point.y-s.pos.y,z:c.anchor.point.z-s.pos.z},-yaw);
 return (k==='left'?-1:1)*local.x>=.10;
}
function floorStroke(s,k,c,hand,delta,elapsed,yaw,environment){
 const down=-delta.y;
 // Lift to re-arm even while held; a single prolonged push cannot repeat.
 if(c.phase==='spent'){
  c.low=Math.min(c.low,hand.y);
  if(hand.y-c.low>=.028)resetStroke(c,hand);
  return null;
 }
 if(c.phase==='plant'){
  if(!validAnchor(s,k,c,yaw)||hand.t-c.activeAt>180||delta.y>.010){
   if(hand.y-c.low>=.028)resetStroke(c,hand);else spend(c,hand);return null;}
  c.low=Math.min(c.low,hand.y);
  // An established contact accepts directional traction. Unreliable depth
  // changes alone cannot start a stroke; only real downstroke samples do.
  if(down<.003&&Math.abs(delta.x)<.025)return null;
  if(down>.003){c.activeAt=hand.t;}
  return {delta:{x:dead(delta.x,.006),y:Math.max(0,down),z:!hand.tag&&down>.003?dead(delta.z,.027):0},elapsed,start:false};
 }
 if(delta.y>.006){resetStroke(c,hand);return null;}
 if(hand.t-c.start.t>310){const previous={x:hand.x-delta.x,y:hand.y-delta.y,z:hand.z-delta.z,t:hand.t-elapsed*1000};resetStroke(c,previous);}
 if(down<.0025&&c.frames===0){resetStroke(c,hand);return null;}
 if(down>.0025)c.frames++;
 const drop=c.peak-hand.y;
 if(drop>=.018&&drop/Math.max(.016,(hand.t-c.start.t)/1000)>.075&&(c.frames>=2||drop>=.030)){
  const anchor=floorAnchor(s,k,hand,yaw,environment);
  if(!anchor){spend(c,hand);return null;}
  c.anchor=anchor;c.phase='plant';c.activeAt=hand.t;c.low=hand.y;
  return {delta:{x:dead(hand.x-c.start.x,.012),y:drop,z:hand.tag?0:dead(hand.z-c.start.z,.045)},elapsed:Math.max(.016,(hand.t-c.start.t)/1000),start:true};
 }
 return null;
}
function horizontalImpulse(stroke,yaw,gain){
 const {delta,elapsed,start}=stroke;
 const speed=delta.y/Math.max(.016,elapsed);
 // Downward motion maps to a forward virtual traction bias. Sideways and
 // depth components steer the opposite way, rather than ignoring direction.
 const x=-delta.x*1.8,z=-(delta.y*.82+clamp(delta.z,-delta.y*1.8,delta.y*1.8)*.85);
 const length=Math.hypot(x,z);
 if(length<.001)return v();
 const amount=start?clamp(.34+length*19+speed*1.08,.32,4.9):clamp(length*14+speed*.31,0,2.0);
 return rotateLocal(v(x/length*amount*gain,0,z/length*amount*gain),yaw);
}
function addPush(s,force,vertical,source,sides,at,count=true,profile=null){
 const velocity=s.velocity;velocity.x+=force.x;velocity.z+=force.z;
 const speed=Math.hypot(velocity.x,velocity.z),chord=source==='button'&&s.buttonPush?.mode==='split'&&s.buttonPush.active?.chord&&sides.length===2,cap=profile?(chord?profile.chordCap:profile.singleCap):chord?12:source==='button'&&s.buttonPush?.mode==='dual'&&s.buttonPush?.profile!=='rhythm'?13:MOTION.maxSpeed;
 if(speed>cap){velocity.x*=cap/speed;velocity.z*=cap/speed;}
 if(vertical>0){
  // The arm has a finite reach: do not stack height into uncontrolled jumps.
  const limit=Math.sqrt(Math.max(0,2*MOTION.gravity*(MOTION.maxHeight-s.pos.y)));
  velocity.y=Math.min(limit,Math.max(velocity.y,vertical));
 }
 if(source!==s.motion.source&&source!=='assist'){s.motion.assistPlant=null;s.motion.assistTime=0;}
 s.motion.source=source;s.motion.sides=[...new Set(sides)];
 if(count)s.hopCount++;
 if(velocity.y>0||s.pos.y>0)s.hop??={assist:source==='assist',elapsed:0,duration:.45};
}
function resolvePlayer(s,old,environment){
 const wanted={...s.pos};
 const resolved=environment?(environment.resolveMovement?environment.resolveMovement(old,wanted,{followTerrain:!s.jump.active&&!s.climbing}):environment.resolve(old,wanted)):boundPosition({...wanted});
 s.pos.x=resolved.x;s.pos.z=resolved.z;s.pos.y=clamp(resolved.y,0,environment?.heightAware?Infinity:environment?(environment.maxClimb??2.1):ROOM.maxClimb);
 // Keep the forward jump impulse while rising against a low ledge.
 // Collision still blocks every substep until the feet clear its top.
 const vaultRise=environment?.heightAware&&s.jump.active&&s.velocity.y>0&&!resolved.ceilingHit;
 if(!vaultRise&&Math.abs(s.pos.x-wanted.x)>.00001)s.velocity.x=0;
 if(!vaultRise&&Math.abs(s.pos.z-wanted.z)>.00001)s.velocity.z=0;
 if(environment?.heightAware){
  // A planted palm keeps its absolute height when the floor reference
  // changes while climbing a ramp or stepping onto another tread.
  if(resolved.baseShift){
   const anchors=new Set([...Object.values(s.buttonPush.active?.targets??{}),...Object.values(s.buttonPush.anchors),...Object.values(s.anchors),...Object.values(s.wallClimb.anchors),s.wallClimb.target,s.motion.assistPlant,...Object.values(s.contacts).map(c=>c?.anchor)]);
   for(const a of anchors)if(a?.point&&(a.surfaceLocked||a.type==='wall'))a.point.y-=resolved.baseShift;
  }
  if(s.jump.active&&Number.isFinite(s.jump.peak))s.jump.peak-=resolved.baseShift??0;
  if(resolved.ceilingHit&&s.velocity.y>0)s.velocity.y=0;
  if(resolved.landed&&s.velocity.y<=0){s.velocity.y=0;s.jump.active=false;s.hop=null;}
 }else if((s.pos.y>=(environment?.maxClimb??ROOM.maxClimb)||s.pos.y<wanted.y-.00001)&&s.velocity.y>0)s.velocity.y=0;
}
function integrate(s,dt,environment,climbing){
 const old={...s.pos},q=s.velocity;
 if(!dt)return;
 const rhythm=s.motion.source==='button'&&s.buttonPush.profile==='rhythm';
 const profile=rhythm?environment?.pushProfile:null;
 const airborne=!climbing&&(s.pos.y>.0001||q.y>0),drag=airborne?(rhythm?(profile?.airDrag??.72):MOTION.airDrag):(rhythm?(profile?.groundDrag??9.5):MOTION.groundDrag);
 const decay=Math.exp(-drag*dt),travel=(1-decay)/drag;
 s.pos.x+=q.x*travel;s.pos.z+=q.z*travel;q.x*=decay;q.z*=decay;
 if(!climbing){
  if(airborne){
   s.pos.y+=q.y*dt-.5*MOTION.gravity*dt*dt;q.y-=MOTION.gravity*dt;
   if(s.pos.y<=0){s.pos.y=0;q.y=0;s.jump.active=false;q.x*=rhythm?.84:.40;q.z*=rhythm?.84:.40;s.hop=null;}
   else{const cap=s.jump.active?(s.jump.peak??environment?.jumpHeight??.80):MOTION.maxHeight;if(s.pos.y>=cap&&old.y<=cap){s.pos.y=cap;q.y=Math.min(0,q.y);}}
  }else{s.pos.y=0;q.y=0;s.hop=null;s.jump.active=false;}
 }else{s.hop=null;q.y=0;s.jump.active=false;}
 if(!airborne&&!climbing&&Math.hypot(q.x,q.z)<.13){q.x=0;q.z=0;}
 if(s.hop)s.hop.elapsed+=dt;
 resolvePlayer(s,old,environment);
}
// Kick off only after the virtual palm has reached a real floor location.
// The floor point remains stationary in world space until the arm releases.
function buttonLocal(s,anchor,yaw,scale=1){
 return rotateLocal({x:(anchor.point.x-s.pos.x)/scale,y:(anchor.point.y-s.pos.y)/scale,z:(anchor.point.z-s.pos.z)/scale},-yaw);
}
function updateButtonPush(s,control,dt,yaw,environment,gain,at){
 const scale=environment?.bodyScale??1,b=s.buttonPush,info=updateButtonIntent(b,control,dt),rhythm=control.profile==='rhythm',split=control.mode==='split';
 const readyTarget=k=>rhythm?(control.readyTargets?.[k]??readyWrist(k)):readyWrist(k);
 const enabled=control.enabled&&info.connected;
 if(!enabled){
  if(s.motion.source==='button'){s.velocity.x=s.velocity.z=0;s.motion.source=null;s.motion.sides=[];}
  return {armed:false,connected:info.connected,phase:'idle'};
 }
 b.ready+=(Number(info.armed||b.phase!=='idle'||!!b.queue)-b.ready)*(1-Math.exp(-dt*23));
 if(split&&b.active&&!b.active.sides.every(k=>control.trigger?.available?.[k])){b.active=null;b.phase='idle';b.time=0;b.anchors={left:null,right:null};}
 // Accept a real second trigger pressed a fraction of a second after
 // the first. Both palms must actually plant before the boost is applied.
 const startWrist=k=>s.liveWrists[k]??(s.visualMemory[k].mode!=='rest'?constrainTrackedWrist({x:k==='left'?-.31:.31,y:1.13,z:.06},bodyTrackedWrist(s.visualHands[k]),MOTION.armReach):readyWrist(k));
 if(split&&info.lateChord&&b.phase==='down'&&b.active?.sides.length===1&&b.clock-b.active.requestAt<=CHORD_WINDOW+1e-8){
  const active=b.active,first=active.sides[0],other=first==='left'?'right':'left';
  const target=floorAnchor(s,other,{x:other==='left'?-.43:.43,y:.058,z:-.72},yaw,environment);
  if(target){
   active.targets[other]=target;active.sides.push(other);active.chord=true;
   active.start[first]=s.liveWrists[first]??b.poses[first]?.target??active.start[first];
   active.start[other]=startWrist(other);active.downTime=.085;b.time=0;
   b.queue=null;b.queuePower=1;b.queueChord=false;
  }else{b.queue=null;b.queuePower=1;b.queueChord=false;}
 }
 if(b.phase==='idle'&&b.queue&&(split||b.ready>=(rhythm?.54:.68))&&!s.jump.active&&s.jump.buffer<=0&&(!rhythm||s.pos.y<.10&&s.velocity.y<.45)){
  const sides=b.queue,power=b.queuePower||1,chord=split&&b.queueChord,requestAt=b.queueAt;b.queue=null;b.queuePower=1;b.queueChord=false;
  const targets={};
  for(const k of sides){
   const a=floorAnchor(s,k,{x:k==='left'?-.43:.43,y:.058,z:-.72},yaw,environment);
   if(a)targets[k]=a;
  }
  if(Object.keys(targets).length&&(b.mode!=='dual'||Object.keys(targets).length===2)){b.active={sides:Object.keys(targets),targets,from:{},start:Object.fromEntries(sides.map(k=>[k,startWrist(k)])),yaw,power,chord,requestAt,downTime:rhythm?.085:.105/Math.sqrt(power),plantTime:rhythm?.075:.105/Math.sqrt(power),recoverTime:rhythm?.105:.125/Math.sqrt(power)};b.phase='down';b.time=0;}
  // If a deliberate press arrives near the top of a virtual bound,
  // retain it until a reachable floor contact is possible.
  else if(s.pos.y>.06){b.queue=sides;b.queuePower=power;b.queueChord=chord;b.queueAt=requestAt;}
 }
 b.time+=dt;
 if(b.phase==='down'&&b.time>=b.active.downTime){
  const active=b.active,valid=active.sides.filter(k=>validAnchor(s,k,{anchor:active.targets[k]},yaw,scale));
  if(valid.length&&(b.mode!=='dual'||valid.length===2)){
   b.anchors=Object.fromEntries(SIDES.map(k=>[k,valid.includes(k)?active.targets[k]:null]));
   const dir=rotateLocal(v(0,0,-1),active.yaw);
   if(rhythm){
    // Ease toward a cadence-limited forward velocity rather than stacking
    // another huge impulse on top of every press. Carry momentum through
    // landing, but never launch an uncommanded hop.
    const profile=split?environment?.pushProfile:null;
    const cadence=clamp((active.power-1)/.72,0,1),single=clamp(((profile?.singleBase??3.75)+cadence*(profile?.singleCadence??3.55))*(split?1.12:1)*gain/1.65*(profile?.scale??1),1.4,profile?.singleCap??8.2);
    const boost=split&&active.chord&&valid.length===2,target=boost?Math.min(profile?.chordCap??11.4,single*(profile?.chordMultiplier??1.8)):single,blend=boost?.96:.88,limit=boost?(profile?.forceChord??11):(profile?.forceSingle??5.5);
    const force=v(clamp((dir.x*target-s.velocity.x)*blend,-limit,limit),0,clamp((dir.z*target-s.velocity.z)*blend,-limit,limit));
    addPush(s,force,(boost?1.95+cadence*.25:1.39+cadence*.20)*(profile?.hopScale??1),'button',valid,at,true,profile);
   }else{
    const strength=3.40*gain*(valid.length===2?1.17:1)*active.power;
    addPush(s,v(dir.x*strength,0,dir.z*strength),1.56+gain*.15+(active.power-1)*.24,'button',valid,at);
   }
   b.phase='plant';b.time=0;
  }else{b.phase='recover';b.time=0;}
 }
 if(b.phase==='plant'&&b.time>=b.active.plantTime){
  for(const k of b.active.sides)b.active.from[k]=rhythm?(s.liveWrists[k]??buttonLocal(s,b.active.targets[k],yaw,scale)):buttonLocal(s,b.active.targets[k],yaw,scale);
  b.anchors={left:null,right:null};b.phase='recover';b.time=0;
 }
 if(b.phase==='recover'&&b.time>=b.active.recoverTime){b.active=null;b.phase='idle';b.time=0;}
 for(const k of SIDES){
  const ready=readyTarget(k);b.poses[k]=!rhythm&&b.ready>.002?{target:ready,weight:b.ready}:null;
  if(!b.active?.sides.includes(k))continue;
  const anchor=b.active.targets[k];
  if(b.phase==='down')b.poses[k]={target:mixWrist(b.active.start?.[k]??ready,buttonLocal(s,anchor,yaw,scale),smoothstep(b.time/(b.phase==='down'?b.active.downTime:b.active.plantTime))),weight:1};
  if(b.phase==='plant'&&!validAnchor(s,k,{anchor},yaw,scale)){
   b.anchors[k]=null;if(!rhythm||!b.active.from[k])b.active.from[k]=buttonLocal(s,anchor,yaw,scale);
   b.poses[k]={target:mixWrist(b.active.from[k],ready,smoothstep(b.time/b.active.plantTime)),weight:1};
  }
  if(b.phase==='recover')b.poses[k]={target:mixWrist(b.active.from[k]??buttonLocal(s,anchor,yaw,scale),ready,smoothstep(b.time/b.active.recoverTime)),weight:1};
 }
 return {armed:info.armed,connected:info.connected,phase:b.phase,boost:split&&!!b.active?.chord&&b.active.sides.length===2};
}
export function roomStep(s,{tracks={},neutral={},trigger={},facing='user',yaw=0,at=0,dt=0,allow=true,sensitivity=1,environment=null,assist=null,assistAllowed=true,horizontalFlip=false,cameraOn=true,buttonControl=null,dualReady=false,climbControl=null,jumpControl=null}={}){
 dt=clamp(dt,0,.065);
 let buttonStatus=null,climbStatus=null;
 if(buttonControl)allow=false;
 else if(s.buttonPush.mode!==null){clearButtonPush(s.buttonPush);if(s.motion.source==='button'){s.velocity.x=s.velocity.z=0;s.motion.source=null;}}
 const bothHeld=!!(dualReady&&((trigger.left&&trigger.available?.left)||(trigger.right&&trigger.available?.right)));
 const old={...s.pos},gain=clamp(sensitivity,.65,2.1),strokes=[],wallMoves=[],wallPushes=[];
 if(s.horizontalFlip!==horizontalFlip){
  s.horizontalFlip=horizontalFlip;s.contacts={left:null,right:null};s.recentGrip={left:null,right:null};s.anchors={left:null,right:null};
  s.visualMemory={left:createVisualMemory(),right:createVisualMemory()};s.velocity.x=s.velocity.z=0;allow=false;
 }
 s.motion.cooldown=Math.max(0,s.motion.cooldown-dt);s.motion.assistTime=Math.max(0,s.motion.assistTime-dt);
 for(const side of SIDES){
  const raw=tracks[side],local=localHand(raw,neutral[side],facing,horizontalFlip);
  const measured=Number.isFinite(raw?.motionX)&&Number.isFinite(raw?.motionY)
   ?localHand({...raw,x:raw.motionX,y:raw.motionY},neutral[side],facing,horizontalFlip):local;
  const fresh=measured&&Number.isFinite(measured.t)&&at-measured.t<=205&&at>=measured.t,hand=fresh?measured:null;
  s.hands[side]=hand;
  if(hand)s.lastVisible[side]=at;
  const partial=raw?.partial?localHand({...raw,partial:false},neutral[side],facing,horizontalFlip):null;
  s.visualHands[side]=updateVisualMemory(s.visualMemory[side],s.visualHands[side],fresh?measured:null,partial,restHand(side),at,dt,cameraOn);
  const held=!!((bothHeld||trigger[side])&&trigger.available?.[side]);
  const extend=held&&!buttonControl;
  s.extension[side]+=(Number(extend)-s.extension[side])*(1-Math.exp(-(dt||1/60)*(extend?65:24)));
  if(!allow||!held){s.contacts[side]=null;s.recentGrip[side]=null;continue;}
  if(!hand){
   // A single blurred interior tag may disappear between two *measured*
   // observations. Brake immediately; keep only a short-lived ready
   // reference, never an anchor or a guessed wrist/velocity.
   const prior=s.contacts[side],h=prior?.last;
   if(raw?.visible===false&&!raw.partial&&prior?.phase==='ready'&&h?.tag&&Math.abs(h.x)<.78&&Math.abs(h.y-ROOM.eye)<.56&&at-h.t<=115)s.recentGrip[side]=prior;
   else if(raw?.partial||at-(s.recentGrip[side]?.last.t??-Infinity)>115)s.recentGrip[side]=null;
   s.contacts[side]=null;continue;
  }
  let c=s.contacts[side],wall=wallContact(s,{...hand,x:sideX(hand.x,side)},yaw,environment);
  // A recently observed pre-press image can establish a baseline, never
  // generate a push. The first real held-button observation supplies motion.
  if((dualReady?raw?.captureAnyHeld:raw?.captureHeld)===false){
   s.recentGrip[side]=null;
   if(at-hand.t<=55&&(!c||c.last.t!==hand.t))s.contacts[side]=newContact(hand,wall);
   continue;
  }
  // Keep a planted contact on its original world point. If it becomes
  // unreachable (or the sample goes stale), release rather than stretching.
  if(!c){
   const prior=s.recentGrip[side];s.recentGrip[side]=null;
   const h=prior?.last,gap=hand.t-(h?.t??-Infinity);
   // A matching decoded ID, small interior displacement and uninterrupted
   // trigger are required. Reappearance after a longer loss always re-arms.
   if(hand.tag&&(dualReady?raw?.captureAnyHeld:raw?.captureHeld)===true&&prior&&gap>0&&gap<=115&&Math.abs(hand.x-h.x)<.16&&Math.abs(hand.y-h.y)<.19&&Math.abs(hand.x)<.78&&Math.abs(hand.y-ROOM.eye)<.56&&(!wall||!wall.climb)){
    c=s.contacts[side]=prior;
   }else{s.contacts[side]=newContact(hand,wall);continue;}
  }
  if(c.anchor&&(!validAnchor(s,side,c,yaw)||at-c.activeAt>195)){
   const low=c.low;spend(c,c.last);if(hand.y-low>=.028)resetStroke(c,c.last);
  }
  if(hand.t===c.last.t)continue;
  const prev=c.last,elapsed=(hand.t-prev.t)/1000,delta=v(hand.x-prev.x,hand.y-prev.y,hand.z-prev.z);c.last={...hand};
  if(elapsed>.26||elapsed<=0||Math.abs(delta.y)>.48||Math.abs(delta.x)>.65){s.contacts[side]=newContact(hand,wall);continue;}
  if(c.type==='wall'&&wall&&!wall.climb&&-delta.y>.008){
   const d=rotateLocal(delta,yaw),into=-(d.x*wall.normal.x+d.z*wall.normal.z);
   if(into<.025&&c.phase==='ready'){c.type='floor';c.wall=null;}
  }
  if(c.type==='wall'){
   if(!wall||!c.wall||wall.normal.x!==c.wall.normal.x||wall.normal.z!==c.wall.normal.z){
    s.contacts[side]=newContact(hand,wall);continue;
   }
   const localMovement=rotateLocal(delta,yaw),into=-(localMovement.x*wall.normal.x+localMovement.z*wall.normal.z),down=-delta.y;
   if(c.phase==='spent'||c.phase==='recoil'){
    c.low=Math.min(c.low,hand.y);if(hand.y-c.low>=.049||into<-.035)resetStroke(c,hand);
    continue;
   }
   if(wall.climb&&down>.007){
    if(!c.anchor&&distance(shoulder(s,side,yaw),wall.point)<MOTION.armReach){c.anchor=wall;c.phase='plant';}
    if(c.anchor){c.activeAt=hand.t;wallMoves.push({side,y:down*3.5*gain,x:-dead(localMovement.x,.008)*gain});}
   }else if(into>.025&&Math.abs(delta.x)+Math.abs(delta.z)>.04){
    c.frames++;if((c.frames>=2||into>.085&&Math.abs(delta.x)>.035)&&distance(shoulder(s,side,yaw),wall.point)<MOTION.armReach){
     c.anchor=wall;c.phase='plant';c.activeAt=hand.t;
     const power=clamp(into/elapsed*.9+into*8,.35,3.6)*gain;
     wallPushes.push({side,force:v(wall.normal.x*power,0,wall.normal.z*power)});
    }
   }else if(delta.y>.025||into<-.02){resetStroke(c,hand);}
   else if(c.phase==='ready')c.frames=0;
   continue;
  }
  // A ready hand may choose a nearby wall, but never change an active floor
  // anchor into a wall or generate an impulse from switching surfaces.
  if(c.phase==='ready'&&wall&&(wall.climb||Math.abs(delta.y)<.008&&Math.abs(delta.x)+Math.abs(delta.z)>.045)){s.contacts[side]=newContact(hand,wall);continue;}
  const stroke=floorStroke(s,side,c,hand,delta,elapsed,yaw,environment);
  if(stroke)strokes.push({side,...stroke});
 }
 // Lost or disconnected tracking stops controller-origin horizontal momentum.
 // Releasing a trigger with a valid observation is different: the current
 // airborne momentum is allowed to land naturally.
 if(s.motion.source==='controller'&&(!allow||!s.motion.sides.some(k=>s.hands[k]&&trigger.available?.[k]))){s.velocity.x=s.velocity.z=0;s.motion.source=null;s.motion.sides=[];s.motion.assistPlant=null;}
 if(!assistAllowed&&s.motion.source==='assist'){s.velocity.x=s.velocity.z=0;s.motion.source=null;s.motion.assistPlant=null;}
 // When B and a shoulder grip are pressed together on the ground, launch
 // first. The continuing held grip is eligible to catch on the next frame.
  // B is a separate, edge-triggered virtual jump. A held or newly
 // reconnected controller cannot continuously jump. Keyboard/touch shares
 // the same grounded check and is independent of controller availability.
 const j=s.jump,wasButtonReady=j.buttonReady,button=!!(jumpControl?.available&&jumpControl.pressed),virtual=!!jumpControl?.assist;
 const jumpEdge=!!jumpControl?.enabled&&((j.buttonReady&&button&&!j.previous)||(virtual&&!j.assistPrevious));
 const interrupt=!!environment?.interruptJump&&jumpEdge&&!j.active;
 const held=climbControl?.buttons??{},wasGripping=s.climbing||s.wallClimb.phase!=='idle';
 for(const k of SIDES)if(!held[k])j.gripBlocked[k]=false;
 const launchBeforeGrip=interrupt||!!environment?.airCatch&&!s.climbing&&!j.active&&s.pos.y<.055&&s.velocity.y<=.15&&jumpEdge;
 if(!launchBeforeGrip&&climbControl&&(!environment||environment.climbTarget)){
  const buttons={...held,left:!!held.left&&!j.gripBlocked.left,right:!!held.right&&!j.gripBlocked.right};
  climbStatus=stepWallClimb(s.wallClimb,{...climbControl,buttons,pos:s.pos,yaw,bounds:environment?.climbBounds??ROOM,targetFor:environment?.climbTarget??null,bodyScale:environment?.bodyScale??1,reach:MOTION.armReach*(environment?.bodyScale??1),hands:s.hands,visualWrists:s.liveWrists,airCatch:!!environment?.airCatch&&(j.active||s.pos.y>.06||s.velocity.y>.15),dt});
 }
 j.buttonReady=!!(jumpControl?.enabled&&jumpControl.available);j.previous=button;j.assistPrevious=virtual;
 // Let a B tap during a small propulsion hop wait briefly for landing.
 // A tap during an explicit jump cannot arm another jump.
 if(!jumpControl?.enabled||wasButtonReady&&!jumpControl?.available&&!virtual||climbStatus?.active||s.climbing||j.active)j.buffer=0;
 else if(jumpEdge)j.buffer=.26;
 else j.buffer=Math.max(0,j.buffer-dt);
 const jumpNow=interrupt||j.buffer>0&&!climbStatus?.active&&!s.climbing&&!j.active&&s.pos.y<.055&&s.velocity.y<=.15;
 if(jumpNow){
  j.buffer=0;
  // Cancel contact animations rather than propelling from an airborne palm.
  const b=s.buttonPush;b.queue=null;b.queuePower=1;b.queueChord=false;b.active=null;b.phase='idle';b.time=0;b.anchors={left:null,right:null};b.poses={left:null,right:null};
  s.motion.assistPlant=null;s.motion.assistTime=0;
  if(interrupt){
   // Jump takes priority over every active locomotion action, including grips.
   if(wasGripping)for(const k of SIDES)if(held[k])j.gripBlocked[k]=true;
   clearButtonPush(b);const pulls=s.wallClimb.pulls;Object.assign(s.wallClimb,createWallClimb(),{pulls});s.climbing=false;climbStatus=null;
   s.anchors={left:null,right:null};s.contacts={left:null,right:null};s.recentGrip={left:null,right:null};
   s.motion.source=null;s.motion.sides=[];s.motion.cooldown=0;
   const launch=rotateLocal(v(0,0,-(environment.jumpForwardSpeed??0)),yaw);s.velocity.x=launch.x;s.velocity.z=launch.z;
   j.peak=Math.min(environment.maxClimb??ROOM.maxClimb,s.pos.y+(environment.jumpHeight??.76));
  }else j.peak=null;
  j.active=true;s.velocity.y=Math.sqrt(2*MOTION.gravity*(interrupt?Math.max(0,j.peak-s.pos.y):(environment?.jumpHeight??.76)));
  s.hop={assist:false,elapsed:0,duration:.74};
 }
 if(climbStatus?.active||environment?.interruptJump&&j.active){
  // Cancel any queued floor stroke while a virtual wall grip is active.
  if(buttonControl)buttonStatus=updateButtonPush(s,{...buttonControl,enabled:false},dt,yaw,environment,gain,at);
 }else if(buttonControl)buttonStatus=updateButtonPush(s,buttonControl,dt,yaw,environment,gain,at);
 const marked=environment?environment.surface?.(s,restHand('left'),yaw)==='wall':practiceWall(s,restHand('left'),yaw)?.climb;
 const assistClimb=!!(!interrupt&&assistAllowed&&assist?.climb&&marked);
 const airborneReach=!!environment?.airCatch&&!!climbStatus?.active&&(s.jump.active||s.pos.y>.06||s.velocity.y>.15)&&!s.wallClimb.anchors.left&&!s.wallClimb.anchors.right;
 const climbing=!!climbStatus?.active&&!airborneReach||assistClimb||!interrupt&&(wallMoves.length>0||SIDES.some(k=>s.contacts[k]?.phase==='plant'&&s.contacts[k]?.anchor?.climb));s.climbing=climbing;
 if(climbing){
  const before={...s.pos};
  s.velocity.x=s.velocity.z=s.velocity.y=0;
  s.pos.y+=climbStatus?.active?climbStatus.rise:assistClimb?dt*1.45:clamp(wallMoves.reduce((n,w)=>n+w.y,0)/Math.max(1,wallMoves.length),0,.27);
  s.pos.x+=wallMoves.length?clamp(wallMoves.reduce((n,w)=>n+w.x,0)/wallMoves.length,-.17,.17):0;
  resolvePlayer(s,before,environment);
 }else if(!(environment?.interruptJump&&j.active)&&(strokes.length||wallPushes.length)){
  const newStrokes=strokes.filter(x=>x.start),forces=strokes.map(x=>horizontalImpulse(x,yaw,gain));
  // Two hands combine forces, but do not double the impulse or count twice.
  const scale=forces.length>1?.60:1;
  const force=forces.reduce((a,f)=>v(a.x+f.x*scale,0,a.z+f.z*scale),v());
  for(const w of wallPushes){force.x+=w.force.x*.85;force.z+=w.force.z*.85;s.contacts[w.side].phase='recoil';}
  const strength=Math.hypot(force.x,force.z),starts=newStrokes.length||wallPushes.length;
  const vertical=starts?clamp(.82+strength*.24,.95,2.30):s.pos.y<.08?clamp(strength*.25,0,1.1):0;
  addPush(s,force,vertical,'controller',[...strokes.map(x=>x.side),...wallPushes.map(x=>x.side)],at,!!starts);
 }else if(!s.jump.active&&s.jump.buffer<=0&&assistAllowed&&(!buttonControl||s.buttonPush.phase==='idle')&&Number.isFinite(assist?.yaw)&&s.motion.cooldown===0&&s.pos.y<.09&&s.velocity.y<=.05){
  const strength=clamp(assist.gain??1.25,.65,1.65);
  const dir=rotateLocal(v(0,0,-1),assist.yaw);
  const next=s.motion.assistSide==='left'?'right':'left';s.motion.assistSide=next;
  // Same impulse integration, plus a world-fixed virtual hand on the floor.
  const hand=rotateLocal(v(0,.085,-.65),assist.yaw-yaw);hand.x+=next==='left'?-.28:.28;
  s.motion.assistPlant=floorAnchor(s,next,hand,yaw,environment);
  s.motion.assistTime=.19;s.motion.cooldown=.19;
  const profile=environment?.pushProfile,scale=(profile?.assistScale??1)*(assist.sprint?1.45:1);
  addPush(s,v(dir.x*3.40*strength*scale,0,dir.z*3.40*strength*scale),1.73+strength*.13,'assist',[],at,true,profile);
 }
 // Time integration runs once per bounded physics substep; fresh camera
 // timestamps above ensure the same observation never applies twice.
 integrate(s,dt,environment,climbing);
 for(const k of SIDES){
  const c=s.contacts[k];
  if(c?.anchor&&!validAnchor(s,k,c,yaw,environment?.bodyScale??1))spend(c,s.hands[k]??c.last);
  const a=c?.phase==='plant'||c?.phase==='recoil'?c.anchor:null;
  const synthetic=s.motion.assistSide===k&&s.motion.assistTime>0&&s.motion.assistPlant&&validAnchor(s,k,{anchor:s.motion.assistPlant},yaw,environment?.bodyScale??1)?s.motion.assistPlant:null;
  const buttonAnchor=s.buttonPush.anchors[k];
  if(buttonAnchor&&!validAnchor(s,k,{anchor:buttonAnchor},yaw,environment?.bodyScale??1))s.buttonPush.anchors[k]=null;
  s.anchors[k]=(climbStatus?.active?s.wallClimb.anchors[k]:null)??s.buttonPush.anchors[k]??a??synthetic??null;
 }
 if(s.motion.assistTime<=0)s.motion.assistPlant=null;
 if(!allow&&!assistAllowed){s.anchors.left=s.anchors.right=null;}
 const traveled=Math.hypot(s.pos.x-old.x,s.pos.z-old.z);s.travel+=traveled;
 return {contacts:{left:s.anchors.left?.type??(s.contacts.left?.phase==='ready'?'ready':null),right:s.anchors.right?.type??(s.contacts.right?.phase==='ready'?'ready':null)},anchors:{...s.anchors},
   buttonStatus,climbStatus,poses:Object.fromEntries(SIDES.map(k=>[k,(climbStatus?.active?s.wallClimb.poses[k]:null)??s.buttonPush.poses[k]])),extended:{...s.extension},hopping:!!s.hop,hopCount:s.hopCount,speed:Math.hypot(s.velocity.x,s.velocity.z)};
}
