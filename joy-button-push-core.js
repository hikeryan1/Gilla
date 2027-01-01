// Default movement: ZR prepares both arms and ZL pushes both palms.
// Legacy input modes remain testable independently of the active game.
const SIDES=['left','right'];
export const CHORD_WINDOW=.075;
const down=b=>!!b?.pressed||b?.value>=.65;
export function shoulderButtons(devices=[]){
 const paired=devices.find(d=>/joy-con\s*\(l\/r\).*extended gamepad/i.test(d.id)&&d.buttons.length>=8);
 const result={left:false,right:false,available:{left:false,right:false}};
 for(const [side,index,label] of [['left',4,'l'],['right',5,'r']]){
  const d=paired??devices.find(d=>d.mapping==='standard'&&new RegExp('joy-con\\s*\\('+label+'\\)','i').test(d.id)&&d.buttons.length>index);
  if(d?.buttons[index]){result.available[side]=true;result[side]=down(d.buttons[index]);}
 }
 return result;
}
export function createButtonPush(){
 return {mode:null,profile:null,phase:'idle',time:0,ready:0,latch:0,prepSide:null,previous:{left:false,right:false,l:false,r:false},previousAvailable:{left:false,right:false},queue:null,queuePower:1,queueChord:false,queueAt:-Infinity,queueExpires:Infinity,pressAt:{left:-Infinity,right:-Infinity},cadence:0,didPushSincePrepare:false,clock:0,lastPushPress:-Infinity,active:null,poses:{left:null,right:null},anchors:{left:null,right:null}};
}
export function clearButtonPush(s){Object.assign(s,createButtonPush());}
export function updateButtonIntent(s,{mode='buttons',profile=null,trigger={},shoulders={},enabled=true}={},dt=0){
 const zl=!!(trigger.left&&trigger.available?.left),zr=!!(trigger.right&&trigger.available?.right),l=!!(shoulders.left&&shoulders.available?.left),r=!!(shoulders.right&&shoulders.available?.right);
 const now={left:zl,right:zr,l,r};
 const connected=mode==='split'?!!(trigger.available?.left||trigger.available?.right):!!(trigger.available?.left||trigger.available?.right)&&((mode==='dual'||mode==='opposite')?!!(trigger.available?.left&&trigger.available?.right):!!(shoulders.available?.left||shoulders.available?.right));
 if(s.mode!==mode||s.profile!==profile){clearButtonPush(s);s.mode=mode;s.profile=profile;s.previous=now;s.previousAvailable={...trigger.available};return {armed:false,connected};}
 if(!enabled||!connected){clearButtonPush(s);s.mode=mode;s.profile=profile;s.previous=now;s.previousAvailable={...trigger.available};return {armed:false,connected};}
 s.clock+=Math.max(0,dt);
 const prior=s.previous,wasArmed=s.latch>0||prior.left||prior.right;
 const rising={left:zl&&!prior.left,right:zr&&!prior.right,l:l&&!prior.l,r:r&&!prior.r};s.previous=now;
 if(mode==='split'){
  // One bounded pending action; closely spaced overlapping trigger edges
  // are recognized as a deliberate two-palm chord, not two speed taps.
  if(s.queue&&s.clock>s.queueExpires){s.queue=null;s.queuePower=1;s.queueChord=false;}
  if(s.queue){
   s.queue=s.queue.filter(k=>trigger.available?.[k]);
   if(s.queue.length<2)s.queueChord=false;
   if(!s.queue.length)s.queue=null;
  }
  for(const k of SIDES)if(!trigger.available?.[k]||!s.previousAvailable[k])s.pressAt[k]=-Infinity;
  const sides=SIDES.filter(k=>rising[k]&&trigger.available?.[k]&&s.previousAvailable[k]);
  s.previousAvailable={...trigger.available};
  for(const k of sides)s.pressAt[k]=s.clock;
  const chordNow=sides.length>0&&zl&&zr&&SIDES.every(k=>s.clock-s.pressAt[k]<=CHORD_WINDOW+1e-8);
  const lateChord=chordNow&&sides.length===1;
  if(sides.length){
   if(!lateChord){
    const gap=s.clock-s.lastPushPress;s.lastPushPress=s.clock;
    const sample=Number.isFinite(gap)?Math.max(0,Math.min(1,(.62-gap)/.48)):0;
    s.cadence=gap>.72?0:s.cadence*.50+sample*.50;
   }
   s.queuePower=1+s.cadence*.72;s.queueExpires=s.clock+.38;s.queueAt=s.clock;
   s.queue=chordNow?['left','right']:[...new Set([...(s.queue??[]),...sides])];
   s.queueChord=chordNow||s.queueChord&&s.queue.length===2;
  }
  return {armed:false,connected,chordNow,lateChord};
 }
 if(mode==='dual'){
  // A tap of ZR keeps both arms prepared until ZL is deliberately pressed.
  // Holding ZR lets the player repeat a two-palm push with each new ZL press.
  const rhythmic=profile==='rhythm',prepared=s.latch>0||prior.right||rhythmic&&zr;
  if(rhythmic&&s.queue&&s.clock>s.queueExpires){s.queue=null;s.queuePower=1;}
  if(rhythmic&&rising.right)s.didPushSincePrepare=false;
  if(rhythmic&&prior.right&&!zr&&s.didPushSincePrepare){s.latch=0;s.queue=null;s.queuePower=1;}
  if(zr)s.latch=Infinity;
  const armed=s.latch>0;
  if(rising.left&&prepared&&armed){
   const gap=s.clock-s.lastPushPress;s.lastPushPress=s.clock;
   // Faster *real* button edges increase the next propulsion impulse.
   // Coalesce rapid taps while recovering into at most one pending push.
   const rateBoost=Number.isFinite(gap)?Math.max(1,Math.min(1.75,1+(.65-gap)*1.65)):1;
   if(rhythmic){
    s.didPushSincePrepare=true;
    const sample=Number.isFinite(gap)?Math.max(0,Math.min(1,(.62-gap)/.48)):0;
    s.cadence=gap>.72?0:s.cadence*.50+sample*.50;
    s.queuePower=1+s.cadence*.72;s.queueExpires=s.clock+.31;
   }else s.queuePower=Math.min(1.85,Math.max(s.queuePower,rateBoost)+(s.queue?.length ? .10 : 0));
   s.queue=['left','right'];
   s.latch=zr?Infinity:0;
  }
  return {armed:s.latch>0,connected};
 }

 s.latch=Math.max(0,s.latch-dt);
 if((rising.left||rising.right)&&(!wasArmed||mode==='buttons')){
  s.prepSide=rising.left?'left':'right';s.latch=2.5;
 }
 if(zl||zr){s.latch=Math.max(s.latch,.18);if(!s.prepSide)s.prepSide=zl?'left':'right';}
 const armed=s.latch>0||zl||zr;
 let sides=[];
 if(mode==='buttons'&&armed){
  if(rising.l)sides.push('left');if(rising.r)sides.push('right');
 }else if(mode==='opposite'&&wasArmed&&s.prepSide){
  const opposite=s.prepSide==='left'?'right':'left';if(rising[opposite])sides=[opposite];
 }
 if(sides.length){
  s.queue=[...new Set([...(s.queue??[]),...sides])];
  // A tapped preparation is consumed by the next explicit push.
  if(!zl&&!zr)s.latch=0;
 }
 return {armed,connected};
}
export const readyWrist=side=>({x:side==='left'?-.43:.43,y:1.17,z:-1.02});
export const smoothstep=t=>{const x=Math.max(0,Math.min(1,t));return x*x*(3-2*x);};
export const mixWrist=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
