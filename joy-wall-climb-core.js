// Original virtual wall climbing: a hand reaches up, grips a stationary wall
// point, and pulls the avatar upward. No actual wall contact is required.
import {smoothstep,mixWrist,readyWrist} from './joy-button-push-core.js?v=3';
import {bodyTrackedWrist,constrainTrackedWrist} from './joy-arm-visual-core.js?v=3';
const SIDES=['left','right'];
export const CLIMB={reachTime:.075,pullTime:.115,rise:.76};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const v=(x=0,y=0,z=0)=>({x,y,z});
const rotate=(p,yaw)=>v(Math.cos(yaw)*p.x+Math.sin(yaw)*p.z,p.y,-Math.sin(yaw)*p.x+Math.cos(yaw)*p.z);
const local=(pos,point,yaw,scale=1)=>rotate(v((point.x-pos.x)/scale,(point.y-pos.y)/scale,(point.z-pos.z)/scale),-yaw);
const shoulder=(pos,side,yaw,scale=1)=>{const d=rotate(v((side==='left'?-.31:.31)*scale,1.13*scale,.06*scale),yaw);return v(pos.x+d.x,pos.y+d.y,pos.z+d.z);};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export function wallGripTarget(pos,side,yaw,bounds,reach=1.445,height=.60){
 const sh=shoulder(pos,side,yaw),f=rotate(v(0,0,-1),yaw);
 const walls=[
  ['x',bounds.minX+.058,v(1,0,0)],['x',bounds.maxX-.058,v(-1,0,0)],
  ['z',bounds.minZ+.058,v(0,0,1)],['z',bounds.maxZ-.058,v(0,0,-1)]
 ];
 let best=null,bestScore=Infinity;
 for(const [axis,value,normal] of walls){
  const facing=-(f.x*normal.x+f.z*normal.z);if(facing<.27)continue;
  const gap=Math.abs(sh[axis]-value);if(gap>1.22)continue;
  const p={x:clamp(sh.x+f.x*.16,bounds.minX+.095,bounds.maxX-.095),y:clamp(sh.y+height,.12,4.51),z:clamp(sh.z+f.z*.16,bounds.minZ+.095,bounds.maxZ-.095)};
  p[axis]=value;
  const rel=local(pos,p,yaw),sign=side==='left'?-1:1;
  if(sign*rel.x<.095)continue;
  if(distance(sh,p)>reach-.035)continue;
  const score=gap+(1-facing)*.35;if(score<bestScore){best={point:p,normal,type:'wall',climb:true};bestScore=score;}
 }
 return best;
}
export function createWallClimb(){
 return {phase:'idle',side:null,lastSide:null,queued:null,previous:{left:false,right:false},anchors:{left:null,right:null},poses:{left:null,right:null},time:0,hold:0,from:null,target:null,gesture:null,pulls:0,mode:null};
}
function reset(c,prev,mode){const pulls=c.pulls;Object.assign(c,createWallClimb(),{previous:prev,mode,pulls});}
const reachable=(pos,side,yaw,anchor,reach,scale=1)=>anchor&&distance(shoulder(pos,side,yaw,scale),anchor.point)<reach-.006&&(side==='left'?-1:1)*local(pos,anchor.point,yaw,scale).x>.075;
export function stepWallClimb(c,{pos,yaw,bounds,reach=1.445,bodyScale=1,buttons={},hands={},visualWrists={},mode='auto',enabled=true,dt=0,targetFor=null,airCatch=false}){
 const now=Object.fromEntries(SIDES.map(k=>[k,!!(buttons[k]&&buttons.available?.[k])]));
 const connected=SIDES.some(k=>buttons.available?.[k]);
 if(!enabled||!connected||c.mode!==null&&c.mode!==mode){reset(c,now,mode);return {active:false,phase:'idle',rise:0,pulls:c.pulls};}
 c.mode=mode;
 const rising=SIDES.filter(k=>now[k]&&!c.previous[k]);c.previous=now;
 if(now.left||now.right)c.hold=.78;else c.hold=Math.max(0,c.hold-dt);
 for(const k of SIDES)if(c.anchors[k]&&!reachable(pos,k,yaw,c.anchors[k],reach,bodyScale))c.anchors[k]=null;
 if(c.phase==='hold'&&!c.anchors.left&&!c.anchors.right){reset(c,now,mode);return {active:false,phase:'idle',rise:0,pulls:c.pulls};}
 // The opposite hand can be queued once while the current pull finishes.
 for(const k of rising)if(k!==c.lastSide)c.queued=k;
 // A held grip can acquire a wall during flight, even if the initial
 // button edge occurred too far from the surface.
 if(airCatch&&(c.phase==='idle'||c.phase==='hold'&&!c.anchors.left&&!c.anchors.right)&&!c.queued){const held=SIDES.find(k=>now[k]);if(held)c.queued=held;}
 const begin=()=>{
  const k=c.queued;if(!k)return;
  c.queued=null;
  const target=targetFor?targetFor(pos,k,yaw,reach):wallGripTarget(pos,k,yaw,bounds,reach);
  if(!target)return;
  c.side=k;c.lastSide=k;c.target=target;c.time=0;c.from=c.anchors[k]?local(pos,c.anchors[k].point,yaw,bodyScale):visualWrists[k]??(hands[k]?constrainTrackedWrist(v(k==='left'?-.31:.31,1.13,.06),bodyTrackedWrist(hands[k]),reach/bodyScale):readyWrist(k));
  c.anchors[k]=null;c.hold=.78;
  if(mode==='camera'){
   const h=hands[k];c.gesture={base:h?.y??null,peak:h?.y??null,last:h?.t??-Infinity,raised:false};
   c.phase='gesture';
  }else c.phase='reach';
 };
 if(c.phase==='idle'||c.phase==='hold')begin();
 let rise=0;
 if(c.phase==='gesture'){
  const h=hands[c.side],g=c.gesture;
  if(!now[c.side]){
   const old=SIDES.find(k=>c.anchors[k]);
   if(!old){reset(c,now,mode);return {active:false,phase:'idle',rise:0,pulls:c.pulls};}
   c.phase='hold';c.side=old;c.time=0;c.lastSide=old;c.hold=Math.max(.3,c.hold);
  }
  if(c.phase==='gesture'&&h&&h.t>g.last){
   if(h.t-g.last>220){g.base=h.y;g.peak=h.y;g.raised=false;}
   g.last=h.t;if(g.base===null)g.base=g.peak=h.y;
   g.base=Math.min(g.base,h.y);g.peak=Math.max(g.peak,h.y);
   if(g.peak-g.base>=.035)g.raised=true;
   if(g.raised&&g.peak-h.y>=.035&&now[c.side]){c.phase='reach';c.time=0;}
  }
 }
 if(c.phase==='reach'){
  if(airCatch&&!c.anchors.left&&!c.anchors.right){const target=targetFor?targetFor(pos,c.side,yaw,reach):wallGripTarget(pos,c.side,yaw,bounds,reach);if(target)c.target=target;}
  c.time+=dt;
  if(c.time>=CLIMB.reachTime){
   if(!reachable(pos,c.side,yaw,c.target,reach,bodyScale)){reset(c,now,mode);return {active:false,phase:'idle',rise:0,pulls:c.pulls};}
   c.anchors[c.side]=c.target;
   // The old hand is released only once the raised hand has acquired a grip.
   c.anchors[c.side==='left'?'right':'left']=null;
   c.phase='pull';c.time=0;c.hold=.78;
  }
 }else if(c.phase==='pull'){
  if(!reachable(pos,c.side,yaw,c.anchors[c.side],reach,bodyScale)){reset(c,now,mode);return {active:false,phase:'idle',rise:0,pulls:c.pulls};}
  const before=smoothstep(c.time/CLIMB.pullTime);c.time+=dt;
  rise=Math.min(Math.max(0,bounds.maxClimb-pos.y),CLIMB.rise*(smoothstep(c.time/CLIMB.pullTime)-before));
  if(c.time>=CLIMB.pullTime){c.phase='hold';c.time=0;c.pulls++;c.hold=Math.max(c.hold,.60);}
 }else if(c.phase==='hold'&&c.hold<=0&&!c.queued){reset(c,now,mode);}
 for(const k of SIDES){
  c.poses[k]=null;
  if(c.phase==='gesture'&&c.side===k)c.poses[k]={target:mixWrist(readyWrist(k),local(pos,c.target.point,yaw,bodyScale),c.gesture.raised?.86:.24),weight:1};
  if(c.phase==='reach'&&c.side===k)c.poses[k]={target:mixWrist(c.from,local(pos,c.target.point,yaw,bodyScale),smoothstep(c.time/CLIMB.reachTime)),weight:1};
 }
 return {active:c.phase!=='idle',phase:c.phase,side:c.side,rise,pulls:c.pulls,waiting:c.phase==='gesture',near:!!(targetFor?(targetFor(pos,'left',yaw,reach)||targetFor(pos,'right',yaw,reach)):(wallGripTarget(pos,'left',yaw,bounds,reach)||wallGripTarget(pos,'right',yaw,bounds,reach)))};
}
