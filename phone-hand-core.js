// First-person camera observations; no shoulder detection required.
// The range is monocular and approximate. Only measured samples generate
// motion inputs; the prediction API cannot return a gesture.
import {palmProjection} from './spatial-hand-core.js?v=0.8.3';
const v=(x=0,y=0,z=0)=>({x,y,z});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z);
const mul=(a,k)=>v(a.x*k,a.y*k,a.z*k);
const len=p=>Math.hypot(p.x,p.y,p.z);
const lerp=(a,b,t)=>add(a,mul(sub(b,a),t));
const bound=(p,max)=>len(p)>max?mul(p,max/len(p)):p;
export const mirrorPhoneImage=points=>points.map(p=>({...p,x:1-p.x}));
export const mirrorPhoneWorld=points=>points?.map(p=>({...p,x:-p.x}));
export function createPhoneHand(){return {stamp:-Infinity,raw:null,target:null,velocity:v(),range:null,seen:false,quality:'waiting'};}
export function missPhoneHand(s){s.seen=false;}
export function observePhoneHand(s,image,world,aspect,stamp,{wide=false,open=true,blocked=false}={}){
 if(!Number.isFinite(stamp)||stamp<=s.stamp)return null;
 const palm=palmProjection(image,world,aspect);
 const w=image?.[0];
 if(!palm||!w||w.x<-.04||w.x>1.04||w.y<-.04||w.y>1.04){missPhoneHand(s);return null;}
 const focal=wide?.48:.84;
 const confident=Number.isFinite(palm.projection)&&palm.projection>.36;
 const corrected=palm.apparent/Math.max(.30,palm.projection??1);
 const depth=clamp(focal*.095/corrected,.22,1.18);
 const d=confident||s.range===null?depth:s.range;
 const raw=v((.5-w.x)*aspect*d/focal,(.5-w.y)*d/focal,-d);
 // Reject observations too close to frame edge as gesture inputs; render
 // the estimated wrist normally but wait for full tracking to return.
 const edge=w.x<.025||w.x>.975||w.y<.025||w.y>.975;
 const elapsed=(stamp-s.stamp)/1000,continuous=s.seen&&s.raw&&elapsed>=.007&&elapsed<.24;
 const first=s.raw===null;
 const jump=continuous&&len(sub(raw,s.raw))>Math.min(.34,.10+4.2*elapsed);
 if(!continuous||jump){s.velocity=v();s.target=s.target?lerp(s.target,raw,.70):raw;}
 else{
  const rate=1-Math.exp(-elapsed*36);
  s.velocity=lerp(s.velocity,bound(mul(sub(raw,s.raw),1/elapsed),3.2),rate);
  s.target=lerp(s.target,raw,rate);
 }
 s.stamp=stamp;s.raw=raw;s.range=d;s.seen=true;s.quality=confident?'camera':'estimated';
 // For weak projection, ignore depth motion instead of guessing it. Raw
 // screen position remains valid for a small downward gesture.
 const ref={x:(.5-w.x)*aspect*.65,y:(.5-w.y)*1.3,z:confident?-.45*Math.log(Math.max(.002,corrected)):0};
 return {target:{...raw},motion:(first||continuous)&&!jump&&!edge&&!blocked?{...raw,ref,space:confident?'phone-metric':'phone-image',quality:s.quality,open,blocked:false}:null};
}
export function samplePhoneHand(s,now,rest){
 if(!s.raw||!s.target)return {target:rest,quality:'resting'};
 const age=Math.max(0,now-s.stamp);
 if(s.seen&&age<115)return {target:s.target,quality:'tracked'};
 // Predict just a small distance, then blend to rest. Never publish this
 // predicted position to the impulse recognizer.
 const extrap=bound(mul(s.velocity,Math.min(.12,age/1000)*.65),.115);
 const predicted=add(s.target,extrap);
 if(age<180)return {target:predicted,quality:'predicted'};
 return {target:lerp(predicted,rest,clamp((age-180)/340,0,1)),quality:age<520?'recovering':'resting'};
}
export function phoneTurnGate(oldAngles,nextAngles,dtMs){
 if(!oldAngles||!nextAngles||!Number.isFinite(dtMs)||dtMs<=0||dtMs>300)return false;
 const dy=Number.isFinite(oldAngles.yaw)&&Number.isFinite(nextAngles.yaw)?Math.atan2(Math.sin(nextAngles.yaw-oldAngles.yaw),Math.cos(nextAngles.yaw-oldAngles.yaw)):0;
 const dp=nextAngles.pitch-oldAngles.pitch;
 return Math.hypot(dy,dp)/Math.max(.016,dtMs/1000)>.8;
}
