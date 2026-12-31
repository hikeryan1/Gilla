// Local moving-color component identity tracker. Colour alone does not authorize a new target.
import {hsv,hueDistance,compatible,projectedX,clamp} from './joy-motion-core.js';
const SIDES=['left','right'];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const areaError=(a,b)=>a?.area>0&&b?.area>0?Math.abs(Math.log(a.area/b.area)):0;
const shapeError=(a,b)=>a?.aspect&&b?.aspect?Math.abs(Math.log(a.aspect/b.aspect)):0;
// Neon red often appears orange/pink; neon blue often appears cyan under
// camera white balance. Merge neighbouring shades before component analysis.
export function controllerColor(h){return h<=.105||h>=.925?'right':h>=.415&&h<=.715?'left':null;}
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b[Math.floor(b.length/2)]};
export function createColorScanner(w,h){
 const n=w*h,labels=new Uint8Array(n),queue=new Int32Array(n),moving=new Uint8Array(n),prev=new Uint8ClampedArray(n*4);let hasPrev=false;
 return function scan(rgba){
  labels.fill(0);moving.fill(0);
  for(let i=0;i<n;i++){
   const j=i*4,r=rgba[j],g=rgba[j+1],b=rgba[j+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b);
   if(hasPrev&&Math.abs(r-prev[j])+Math.abs(g-prev[j+1])+Math.abs(b-prev[j+2])>36)moving[i]=1;
   if(mx<38||mx-mn<19||(mx-mn)/mx<.26)continue;
   // Red wraps around zero; bins are centred rather than edge-aligned.
   const c=hsv(r,g,b),family=controllerColor(c.h);labels[i]=family==='left'?13:family==='right'?14:1+Math.round(c.h*12)%12;
  }
  const cand=[];
  for(let p=0;p<n;p++){
   const label=labels[p];if(!label)continue;labels[p]=0;queue[0]=p;
   let a=0,b=1,sx=0,sy=0,minX=w,maxX=0,minY=h,maxY=0,sr=0,sg=0,sb=0,motion=0;
   while(a<b){
    const i=queue[a++],x=i%w,y=(i/w)|0,j=i*4;sx+=x;sy+=y;sr+=rgba[j];sg+=rgba[j+1];sb+=rgba[j+2];motion+=moving[i];minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    if(x&&labels[i-1]===label){labels[i-1]=0;queue[b++]=i-1;}if(x<w-1&&labels[i+1]===label){labels[i+1]=0;queue[b++]=i+1;}
    if(y&&labels[i-w]===label){labels[i-w]=0;queue[b++]=i-w;}if(y<h-1&&labels[i+w]===label){labels[i+w]=0;queue[b++]=i+w;}
   }
   const bw=maxX-minX+1,bh=maxY-minY+1,fill=b/(bw*bh),area=b/n;
   if(b<Math.max(8,n*.000085)||area>.15||bw<2||bh<2||fill<.20)continue;
   const r=sr/b,g=sg/b,bl=sb/b,cv=hsv(r,g,bl);
   cand.push({...cv,family:label===13?'left':label===14?'right':null,r,g,b:bl,x:(sx/b+.5)/w,y:(sy/b+.5)/h,area,aspect:Math.max(bw,bh)/Math.max(1,Math.min(bw,bh)),fill,motion:motion/b,box:{x:minX/w,y:minY/h,w:bw/w,h:bh/h},confidence:clamp(fill*.58+Math.min(1,b/75)*.42,0,1)});
  }
  prev.set(rgba);hasPrev=true;return cand;
 };
}
export function createAutoCalibration(){return {samples:{left:[],right:[]},done:{left:null,right:null}};}
export function autoCalibrationStep(s,candidates,facing='user'){
 for(const side of SIDES){
  if(s.done[side])continue;
  const history=s.samples[side],last=history.at(-1),other=s.done[side==='left'?'right':'left'];
  const available=candidates.filter(c=>{
   const x=projectedX(c.x,facing);return x>(side==='left'?.06:.53)&&x<(side==='left'?.47:.94)&&c.y>.13&&c.y<.91&&c.area>.00028&&c.area<.055&&c.aspect<7&&(!other||compatible(c,other));
  });
  // Only begin with moving pixels; continue the same object through still frames.
  let best=null,score=-Infinity;
  for(const c of available){
   if(!last&&c.motion<.055)continue;
   if(last&&(distance(last,c)>.20||hueDistance(last.h,c.h)>.072||areaError(last,c)>1.3))continue;
   const k=c.confidence+c.motion*.9-(last?distance(last,c)*3:Math.abs(projectedX(c.x,facing)-(side==='left'?.27:.73))*.6);
   if(k>score){score=k;best=c;}
  }
  if(!best){if(history.length>0)history.splice(0,history.length);continue;}
  history.push(best);if(history.length>28)history.shift();
  const first=history[0],motionCount=history.filter(c=>c.motion>=.055).length,travel=Math.max(...history.map(c=>distance(first,c)));
  if(history.length>=7&&motionCount>=3&&travel>=.023){
   const m=history.reduce((a,b)=>b.motion<a.motion?b:a,best);
   s.done[side]={...m,x:best.x,y:best.y,area:median(history.map(c=>c.area)),aspect:median(history.map(c=>c.aspect)),fill:median(history.map(c=>c.fill)),box:best.box,profile:true};
  }
 }
 if(s.done.left&&s.done.right&&!compatible(s.done.left,s.done.right)){
  s.done.right=null;s.samples.right=[];return {complete:false,similar:true,progress:{left:1,right:0}};
 }
 return {complete:!!(s.done.left&&s.done.right),progress:Object.fromEntries(SIDES.map(k=>[k,s.done[k]?1:Math.min(.9,s.samples[k].length/7)]))};
}
// The scanner returns geometric and motion evidence for each colour component.
// A locked identity cannot teleport to a different blob when occluded.
export function createIdentityState(){return {left:{last:null,pending:null,misses:0},right:{last:null,pending:null,misses:0}};}
export function clearIdentity(s,side){s[side]={last:null,pending:null,misses:0};}
function profileMatch(c,m){
 return (hueDistance(c.h,m.h)<.085||(m.family&&m.family===c.family&&hueDistance(c.h,m.h)<.18))&&c.s>=Math.max(.24,m.s*.40)&&c.v>=Math.max(.12,m.v*.25)&&(!m.area||areaError(c,m)<2.0)&&(!m.aspect||shapeError(c,m)<1.25);
}
export function identifyController(s,side,marker,candidates,t){
 if(!marker)return null;const state=s[side],last=state.last,prior=last??marker;
 const candidates2=[];
 for(const c of candidates){
  if(!profileMatch(c,marker))continue;
  const d=distance(c,prior),ratio=areaError(c,prior);
  const elapsed=last?Math.max(0,Math.min(300,t-last.t)):0;
  const pendingNear=state.pending&&distance(c,state.pending)<.09;
  const recovering=state.misses>=12&&last&&(c.motion>.09||pendingNear);
  const gate=last?(recovering?1.0:Math.min(c.motion>.10?.36:.28,.065+elapsed*.0017+Math.min(.14,(last.speed??0)*.030)+(c.motion>.10?.065:0))):.135;
  if(d>gate||ratio>(recovering?2.0:1.45))continue;
  // A far static patch cannot be treated as the previously moving controller.
  if(last&&d>Math.max(.045,Math.sqrt(last.area)*1.1)&&c.motion<.045&&!(state.pending&&distance(c,state.pending)<.055))continue;
  // Reacquisition requires evidence of movement, except essentially the same location.
  if(state.misses>=2&&(c.motion<.05||d>.16)&&d>.035&&!recovering&&!(state.pending&&distance(c,state.pending)<.055))continue;
  const score=1.25*c.confidence-d*4.4-ratio*.45-shapeError(c,marker)*.24-hueDistance(c.h,marker.h)*4.5+Math.min(.3,c.motion*.42);
  candidates2.push({c,score});
 }
 candidates2.sort((a,b)=>b.score-a.score);let best=candidates2[0]?.c;
 // Similar plausible targets are ambiguous: hold last pose, don't select either.
 if(best&&candidates2.length>1&&candidates2[0].score-candidates2[1].score<.10&&distance(best,candidates2[1].c)>.025)best=null;
 if(!best){state.misses++;state.pending=null;return null;}
 if(state.misses>=2&&last&&distance(best,last)>.035){
  const count=state.pending&&distance(best,state.pending)<=.09?(state.pending.count??1)+1:1;
  if(count<(distance(best,last)>.23?3:2)){state.pending={...best,count};state.misses++;return null;}
 }
 const speed=last?distance(best,last)/Math.max(.016,(t-last.t)/1000):0;
 state.last={...best,t,speed};state.misses=0;state.pending=null;
 return best;
}
export function automaticTriggerAssignments(devices,existing={}){
 const known=devices.find(d=>/joy-con\s*\(l\/r\).*extended gamepad/i.test(d.id)&&d.buttons.length>=8);
 const result={...existing};
 for(const [side,button] of [['left',6],['right',7]]){
  if(devices.some(d=>d.key===result[side]?.key))continue;
  const individual=devices.find(d=>d.mapping==='standard'&&new RegExp('joy-con\\s*\\('+ (side==='left'?'l':'r') +'\\)','i').test(d.id)&&d.buttons.length>button);
  const dev=known??individual;
  if(dev)result[side]={key:dev.key,index:dev.index,id:dev.id,button};
 }
 return result;
}

// Automatic acquisition for the common blue-left/red-right pair. No screen
// zones, pose ritual, or requirement to see both controllers simultaneously.
export function createQuickAcquire(){return {left:null,right:null};}
export function controllerCandidates(side,candidates){
 return candidates.filter(c=>!c.partial&&(c.family??controllerColor(c.h))===side&&c.s>=.26&&c.area>=.000085&&c.area<.11&&c.aspect<=11&&c.fill>=.20);
}
// A held trigger gives a strong identity cue, not a position measurement.
// Require visible displacement even with the trigger held; static scenery
// cannot become a hand merely because the user presses a button.
export function quickAcquire(s,side,candidates,{pressed=false}={}){
 const eligible=controllerCandidates(side,candidates);
 let prior=s[side];
 // If a static background patch was observed first, allow a newly moving
 // component to become the seed rather than following the wall forever.
 if(prior&&prior.moving===0&&eligible.some(c=>c.motion>.07&&distance(c,prior.c)>.045)&&!eligible.some(c=>c.motion>.035&&distance(c,prior.c)<.035))prior=null;
 let best=null,score=-Infinity,runner=null,runnerScore=-Infinity;
 for(const c of eligible){
  const d=prior?distance(c,prior.c):0,ratio=prior?areaError(c,prior.c):0;
  if(prior&&(d>.43||ratio>2.1))continue;
  const k=c.confidence*.65+Math.min(.34,c.motion)*2.2+Math.min(.22,Math.sqrt(c.area)*3)
   -(prior?d*1.1+ratio*.17:0);
  if(k>score){runner=best;runnerScore=score;best=c;score=k;}
  else if(k>runnerScore){runner=c;runnerScore=k;}
 }
 if(best&&runner&&score-runnerScore<.10&&distance(best,runner)>.05){
  // Prefer the one already followed; otherwise wait for a clearer motion cue.
  if(!prior||Math.abs(distance(best,prior.c)-distance(runner,prior.c))<.035)best=null;
 }
 if(!best){
  if(prior&&prior.misses<2)s[side]={...prior,misses:prior.misses+1};else s[side]=null;
  return null;
 }
 const first=prior?.first??best,delta=prior?distance(best,prior.c):0;
 // If still for a long time, keep the current observation as a fresh anchor.
 const age=(prior?.age??0)+1,travel=Math.max(prior?.travel??0,distance(first,best));
 const moving=(prior?.moving??0)+(prior&&delta>=.003&&best.motion>=.018?1:0);
 const state={c:best,first,age,moving,travel,misses:0};
 const enough=pressed?age>=2&&moving>=1&&travel>=.005:age>=3&&moving>=2&&travel>=.009;
 if(enough){s[side]=null;return {...best,profile:true};}
 s[side]=age>=24?{...state,first:best,age:1,moving:0,travel:0}:state;
 return null;
}
// Selecting the visible component (not an individual tiny pixel patch) is a
// fallback for nonstandard colors or visually ambiguous scenes.
export function tappedController(candidates,x,y){
 const near=candidates.filter(c=>c.box&&x>=c.box.x-.012&&y>=c.box.y-.012&&x<=c.box.x+c.box.w+.012&&y<=c.box.y+c.box.h+.012);
 return near.sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0]??null;
}
// Ignore cropped color components: their centroid and apparent area change
// abruptly at the image boundary even if the actual controller does not.
export function rejectEdgeComponents(candidates,rect={x:0,y:0,w:1,h:1}){
 const margin=.006;
 return candidates.filter(c=>c.box&&c.box.x>rect.x+margin&&c.box.y>rect.y+margin&&c.box.x+c.box.w<rect.x+rect.w-margin&&c.box.y+c.box.h<rect.y+rect.h-margin);
}
