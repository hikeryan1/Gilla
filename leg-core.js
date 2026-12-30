// Leg-only locomotion. Only anatomical hips and knees can produce a step.
export const LEG_IDS=[23,24,25,26];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const good=p=>p&&Number.isFinite(p.x+p.y+p.z)&&Math.min(p.visibility??0,p.presence??1)>=.48&&p.x>=.015&&p.x<=.985&&p.y>=.015&&p.y<=.985;
export function visibleLegJoints(points){return LEG_IDS.filter(i=>good(points?.[i])).length;}
export function legSample(points,aspect=4/3){
 if(visibleLegJoints(points)!==4)return null;
 const h=[points[23],points[24]],k=[points[25],points[26]];
 const d=(p,q)=>Math.hypot((p.x-q.x)*aspect,p.y-q.y);
 // The longer thigh provides scale without needing feet or ankles.
 const lens=h.map((p,i)=>d(p,k[i]));
 const scale=Math.max(...lens,d(h[0],h[1])*.85);
 if(scale<.025||scale>1.2||Math.min(...lens)<scale*.12)return null;
 const knee=h.map((p,i)=>(k[i].y-p.y)/scale);
 if(knee.some(v=>v<-.10)||Math.max(...knee)<.37)return null;
 return {knee,kDiff:knee[1]-knee[0],scale,confidence:Math.min(...LEG_IDS.map(i=>Math.min(points[i].visibility??0,points[i].presence??1)))};
}
export function createLegWalk(){
 return {count:0,lastStamp:-Infinity,lastSeen:-Infinity,visible:0,ready:false,base:null,neutralSince:null,neutralSamples:0,candidate:null,candidateTime:0,candidateSamples:0,lastSide:null,lastStep:-Infinity,pending:0,lastProgress:-Infinity,peak:0,stepDistance:0,latched:null,phase:'framing',valid:false,previous:null,noise:0};
}
export function resetLegWalk(s){
 const count=s.count;Object.assign(s,createLegWalk());s.count=count;return s;
}
function lose(s,visible,stamp){
 resetLegWalk(s);s.visible=visible;s.lastStamp=stamp;s.phase='framing';
}
// A lift earns a small distance budget, not a timed velocity burst.
function earn(s,lift,now){
 const peak=clamp(lift,0,.60);
 if(peak<=s.peak+.006)return;
 const distance=Math.min(.72,Math.max(0,peak-.012)*2.65);
 const delta=Math.max(0,distance-s.stepDistance);
 s.peak=peak;s.stepDistance=distance;
 if(delta>0){s.pending=Math.min(.72,s.pending+delta);s.lastProgress=now;}
}
export function updateLegWalk(s,points,stamp,now=stamp,aspect=4/3){
 if(!Number.isFinite(stamp)||!Number.isFinite(now)||stamp<=s.lastStamp||now-stamp>450)return false;
 if(now-s.lastSeen>450&&Number.isFinite(s.lastSeen))resetLegWalk(s);
 const visible=visibleLegJoints(points),p=legSample(points,aspect);
 if(!p){lose(s,visible,stamp);return false;}
 const prior=s.previous;
 s.previous={kDiff:p.kDiff,knee:[...p.knee],stamp};
 s.visible=visible;s.valid=true;s.lastStamp=stamp;s.lastSeen=now;
 // Begin with a balanced, nearly still stance. A held raised foot should
 // not become the neutral calibration. Smooth only while balanced.
 if(!s.ready){
  s.phase='calibrating';
  const balanced=Math.abs(p.kDiff)<.10;
  if(!balanced){s.neutralSince=null;s.neutralSamples=0;s.base=null;return false;}
  if(!s.base||Math.abs(p.kDiff-s.base.kDiff)>.045){
   s.base={kDiff:p.kDiff,knee:[...p.knee]};
   s.neutralSince=stamp;s.neutralSamples=1;return false;
  }
  s.neutralSamples++;
  if(stamp-s.neutralSince<250||s.neutralSamples<3)return false;
  s.ready=true;s.phase='ready';return false;
 }
 const k=p.kDiff-s.base.kDiff;
 const side=k>=0?0:1;
 const kneeLift=s.base.knee[side]-p.knee[side];
 // A knee must rise relative to its own hip and the opposite knee.
 // Equal motion, body bobbing, and hands cannot trigger a step.
 const threshold=Math.max(.054,s.noise*3.2);
 const raised=Math.abs(k)>=threshold&&kneeLift>=Math.max(.038,s.noise*2);
 const balanced=Math.abs(k)<.030;
 if(balanced){
  if(prior)s.noise=clamp(s.noise*.85+Math.abs(p.kDiff-prior.kDiff)*.15,0,.045);
  s.latched=null;s.candidate=null;s.candidateSamples=0;s.phase='ready';s.peak=0;s.stepDistance=0;s.pending=0;
  // Slow neutral correction avoids learning a sustained lift.
  if(now-s.lastStep>700){
   for(let i=0;i<2;i++)s.base.knee[i]+=(p.knee[i]-s.base.knee[i])*.035;
   s.base.kDiff+=(p.kDiff-s.base.kDiff)*.035;
  }
  return false;
 }
 if(s.latched===side){
  // Only additional upward excursion earns movement. A held or descending
  // knee, even with repeated tracking frames, cannot create extra travel.
  if(raised)earn(s,kneeLift,now);
  s.candidate=null;s.candidateSamples=0;s.phase='ready';return false;
 }
 if(!raised){s.candidate=null;s.candidateSamples=0;s.phase='ready';return false;}
 // A clear, high-confidence lift with a fresh onset starts immediately.
 // Smaller/uncertain changes must be confirmed by the next camera frame.
 const delta=prior?p.kDiff-prior.kDiff:0,dt=prior?stamp-prior.stamp:Infinity;
 const strong=p.confidence>=.68&&dt>=12&&dt<=155&&Math.abs(k)>=Math.max(.115,threshold*1.5)&&kneeLift>=.075&&Math.sign(delta)===Math.sign(k)&&Math.abs(delta)>=Math.max(.045,s.noise*3);
 if(!strong){
  if(s.candidate!==side){s.candidate=side;s.candidateTime=stamp;s.candidateSamples=1;s.phase='step';return false;}
  s.candidateSamples++;
  if(s.candidateSamples<2||stamp-s.candidateTime<12)return false;
 }
 if(now-s.lastStep<120||s.lastSide===side&&now-s.lastStep<950){s.latched=side;s.peak=1;s.stepDistance=.72;s.candidate=null;return false;}
 s.lastSide=side;s.lastStep=now;s.latched=side;s.candidate=null;s.candidateSamples=0;s.count++;
 s.peak=0;s.stepDistance=0;earn(s,kneeLift,now);s.phase='step';return true;
}
export function legWalkSpeed(s,now){
 if(!s.ready||!s.valid||now-s.lastSeen>180||now-s.lastStamp>300||now-s.lastProgress>180||s.pending<=0)return 0;
 return Math.min(6.2,s.pending*40);
}
export function consumeLegDistance(s,now,dt,scale=1){
 const speed=legWalkSpeed(s,now);
 if(!speed){s.pending=0;return 0;}
 const distance=Math.min(s.pending,speed*clamp(dt,0,.06));s.pending-=distance;return distance*clamp(scale,.5,2);
}
export function legWalkLabel(s,now){
 if(!s.valid||now-s.lastSeen>360||now-s.lastStamp>420)return 'Show hips & knees';
 if(!s.ready)return 'Calibrating · keep feet still';
 if(legWalkSpeed(s,now)>0)return 'Walking · steps '+s.count;
 return 'Ready · steps '+s.count;
}
