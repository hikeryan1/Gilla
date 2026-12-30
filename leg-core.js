// Leg-only locomotion. Only anatomical hips, knees and ankles can produce a step.
export const LEG_IDS=[23,24,25,26,27,28];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const good=p=>p&&Number.isFinite(p.x+p.y+p.z)&&Math.min(p.visibility??0,p.presence??1)>=.48&&p.x>=.015&&p.x<=.985&&p.y>=.015&&p.y<=.985;
export function visibleLegJoints(points){return LEG_IDS.filter(i=>good(points?.[i])).length;}
export function legSample(points,aspect=4/3){
 if(visibleLegJoints(points)!==6)return null;
 const h=[points[23],points[24]],k=[points[25],points[26]],a=[points[27],points[28]];
 const d=(p,q)=>Math.hypot((p.x-q.x)*aspect,p.y-q.y);
 const lens=h.map((p,i)=>d(p,k[i])+d(k[i],a[i]));
 // Use the longer visible leg as a scale. Translation and modest camera
 // distance changes then do not resemble a step.
 const scale=Math.max(...lens);
 if(scale<.13||scale>1.5||Math.min(...lens)<scale*.45)return null;
 const knee=h.map((p,i)=>(k[i].y-p.y)/scale);
 const ankle=h.map((p,i)=>(a[i].y-p.y)/scale);
 // Require hips above knees and ankles well below the hips. Do not infer
 // walking from a cropped frame, inverted pose or a horizontal person.
 if(ankle.some(v=>v<.26)||knee.some(v=>v<-.06))return null;
 return {knee,ankle,kDiff:knee[1]-knee[0],aDiff:ankle[1]-ankle[0],scale};
}
export function createLegWalk(){
 return {count:0,lastStamp:-Infinity,lastSeen:-Infinity,visible:0,ready:false,base:null,neutralSince:null,neutralSamples:0,candidate:null,candidateTime:0,candidateSamples:0,lastSide:null,lastStep:-Infinity,pulseUntil:-Infinity,latched:null,phase:'framing',valid:false};
}
export function resetLegWalk(s){
 const count=s.count;Object.assign(s,createLegWalk());s.count=count;return s;
}
function lose(s,visible,stamp){
 resetLegWalk(s);s.visible=visible;s.lastStamp=stamp;s.phase='framing';
}
export function updateLegWalk(s,points,stamp,now=stamp,aspect=4/3){
 if(!Number.isFinite(stamp)||!Number.isFinite(now)||stamp<=s.lastStamp||now-stamp>450)return false;
 if(now-s.lastSeen>450&&Number.isFinite(s.lastSeen))resetLegWalk(s);
 const visible=visibleLegJoints(points),p=legSample(points,aspect);
 if(!p){lose(s,visible,stamp);return false;}
 s.visible=visible;s.valid=true;s.lastStamp=stamp;s.lastSeen=now;
 // Begin with a balanced, nearly still stance. A held raised foot should
 // not become the neutral calibration. Smooth only while balanced.
 if(!s.ready){
  s.phase='calibrating';
  const balanced=Math.abs(p.aDiff)<.07&&Math.abs(p.kDiff)<.065;
  if(!balanced){s.neutralSince=null;s.neutralSamples=0;s.base=null;return false;}
  if(!s.base||Math.abs(p.aDiff-s.base.aDiff)>.035||Math.abs(p.kDiff-s.base.kDiff)>.035){
   s.base={aDiff:p.aDiff,kDiff:p.kDiff,knee:[...p.knee],ankle:[...p.ankle]};
   s.neutralSince=stamp;s.neutralSamples=1;return false;
  }
  s.neutralSamples++;
  if(stamp-s.neutralSince<250||s.neutralSamples<3)return false;
  s.ready=true;s.phase='ready';return false;
 }
 const a=p.aDiff-s.base.aDiff,k=p.kDiff-s.base.kDiff;
 const side=a>=0?0:1,sign=side===0?1:-1;
 const ankleLift=s.base.ankle[side]-p.ankle[side],kneeLift=s.base.knee[side]-p.knee[side];
 // The raised leg must shorten relative to its own hip AND the other leg.
 // Simultaneous squat, torso bobbing, arm gestures and camera translation do not qualify.
 const raised=Math.abs(a)>=.058&&k*sign>=.029&&ankleLift>=.036&&kneeLift>=.018;
 const balanced=Math.abs(a)<.031&&Math.abs(k)<.027;
 if(balanced){
  s.latched=null;s.candidate=null;s.candidateSamples=0;s.phase='ready';
  // Slow neutral correction avoids learning a sustained lift.
  if(now-s.lastStep>700){
   for(let i=0;i<2;i++){s.base.ankle[i]+=(p.ankle[i]-s.base.ankle[i])*.035;s.base.knee[i]+=(p.knee[i]-s.base.knee[i])*.035;}
   s.base.aDiff+=(p.aDiff-s.base.aDiff)*.035;s.base.kDiff+=(p.kDiff-s.base.kDiff)*.035;
  }
  return false;
 }
 if(!raised||s.latched===side){
  s.candidate=null;s.candidateSamples=0;s.phase='ready';return false;
 }
 // Confirm consecutive fresh observations. Once accepted, a foot held up
 // cannot keep moving; repeated lifts on one side do not become continuous gait.
 if(s.candidate!==side){s.candidate=side;s.candidateTime=stamp;s.candidateSamples=1;s.phase='step';return false;}
 s.candidateSamples++;
 if(s.candidateSamples<2||stamp-s.candidateTime<28)return false;
 if(now-s.lastStep<145||s.lastSide===side&&now-s.lastStep<950){s.latched=side;s.candidate=null;return false;}
 s.lastSide=side;s.lastStep=now;s.latched=side;s.candidate=null;s.candidateSamples=0;s.count++;
 // A bounded pulse carries movement through the brief transition between
 // feet. Stopping, stale pose or missing legs immediately end locomotion.
 s.pulseUntil=now+310;s.phase='step';return true;
}
export function legWalkSpeed(s,now){
 if(!s.ready||!s.valid||now-s.lastSeen>360||now-s.lastStamp>420||now>=s.pulseUntil)return 0;
 return 3.4*clamp((s.pulseUntil-now)/110,0,1);
}
export function legWalkLabel(s,now){
 if(!s.valid||now-s.lastSeen>360||now-s.lastStamp>420)return 'Show hips, knees & ankles';
 if(!s.ready)return 'Calibrating · keep feet still';
 if(legWalkSpeed(s,now)>0)return 'Walking · steps '+s.count;
 return 'Ready · steps '+s.count;
}
