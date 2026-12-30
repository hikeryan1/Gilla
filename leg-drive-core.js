// Hip/knee-only stride recognition. Every confirmed lift earns bounded
// virtual distance, independently of hands, feet or camera turning.
import {legSample,visibleLegJoints} from './leg-core.js?v=0.7.4';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function createLegDrive(){return {ready:false,count:0,base:null,calibration:0,first:-Infinity,stamp:-Infinity,seen:-Infinity,prev:null,latch:null,candidate:null,lastStep:-Infinity,lastSide:null,peak:0,earned:0,pending:0,progress:-Infinity,noise:0,visible:0};}
export function resetLegDrive(s){const count=s.count;Object.assign(s,createLegDrive());s.count=count;}
function earn(s,lift,now){
 const peak=clamp(lift,0,.65);
 if(peak<=s.peak+.008)return;
 const distance=Math.min(1.8,.32+4.3*peak);
 s.pending=Math.min(2.35,s.pending+Math.max(0,distance-s.earned));
 s.peak=peak;s.earned=distance;s.progress=now;
}
export function updateLegDrive(s,points,stamp,now=stamp,aspect=4/3){
 if(!Number.isFinite(stamp)||stamp<=s.stamp||now-stamp>350)return false;
 if(now-s.seen>420)resetLegDrive(s);
 s.stamp=stamp;s.visible=visibleLegJoints(points);
 const p=legSample(points,aspect);
 if(!p){const n=s.visible;resetLegDrive(s);s.stamp=stamp;s.visible=n;return false;}
 const prev=s.prev;s.prev={...p,stamp};s.seen=now;
 if(!s.ready){
  if(Math.abs(p.kDiff)>.095){s.base=null;s.calibration=0;return false;}
  if(!s.base||Math.abs(p.kDiff-s.base.kDiff)>.05){s.base={knee:[...p.knee],kDiff:p.kDiff};s.first=stamp;s.calibration=1;return false;}
  s.calibration++;
  if(s.calibration>=3&&stamp-s.first>=65)s.ready=true;
  return false;
 }
 const d=p.kDiff-s.base.kDiff,side=d>=0?0:1;
 const lift=s.base.knee[side]-p.knee[side],other=s.base.knee[1-side]-p.knee[1-side];
 const threshold=Math.max(.043,s.noise*3.5);
 if(Math.abs(d)<.030){
  s.latch=null;s.candidate=null;s.peak=s.earned=0;
  if(prev&&Math.abs(prev.kDiff-s.base.kDiff)<.030)s.noise=clamp(s.noise*.85+Math.abs(p.kDiff-prev.kDiff)*.15,0,.035);
  if(now-s.lastStep>500){s.base.kDiff+=(p.kDiff-s.base.kDiff)*.045;s.base.knee=s.base.knee.map((v,i)=>v+(p.knee[i]-v)*.045);}
  return false;
 }
 // Symmetric lifts/crouches cannot be gait. A held knee never repeats.
 const raised=Math.abs(d)>=threshold&&lift>=.035&&lift-other>=threshold;
 if(!raised){s.candidate=null;return false;}
 if(s.latch===side){earn(s,lift,now);return false;}
 const delta=prev?p.kDiff-prev.kDiff:0;
 const strong=p.confidence>=.67&&prev&&stamp-prev.stamp<=160&&Math.abs(d)>=Math.max(.075,threshold*1.4)&&lift>=.055&&Math.sign(delta)===Math.sign(d)&&Math.abs(delta)>=.028;
 if(!strong){
  if(s.candidate?.side!==side){s.candidate={side,stamp};return false;}
  if(stamp-s.candidate.stamp<12)return false;
 }
 if(now-s.lastStep<105||s.lastSide===side&&now-s.lastStep<720){s.latch=side;s.peak=.65;s.earned=1.8;s.candidate=null;return false;}
 s.count++;s.lastStep=now;s.lastSide=s.latch=side;s.candidate=null;s.peak=s.earned=0;earn(s,lift,now);
 return true;
}
export function consumeLegDrive(s,now,dt,gain=2.5){
 if(!s.ready||now-s.seen>320||now-s.stamp>420||now-s.progress>560){s.pending=0;return 0;}
 if(s.pending<=0)return 0;
 gain=clamp(gain,.5,4);const distance=Math.min(s.pending*gain,clamp(dt,0,.05)*Math.min(11,5+gain*2));
 s.pending=Math.max(0,s.pending-distance/gain);return distance;
}
export function legDriveLabel(s,now){
 if(now-s.seen>360||s.visible<4)return 'Show hips & knees';
 if(!s.ready)return 'Auto-calibrating legs';
 return (s.pending>.015&&now-s.progress<560?'Walking':'Ready')+' · steps '+s.count;
}
