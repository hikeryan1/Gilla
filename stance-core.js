// Guard arm locomotion from real walking and whole-body translation.
// Raw lower-body landmarks are never a source of game travel.
const good=p=>p&&Number.isFinite(p.x+p.y+(p.z??0))&&Math.min(p.visibility??1,p.presence??1)>=.42&&p.x>0&&p.x<1&&p.y>0&&p.y<1;
const avg=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export function createStanceGuard(){return {base:null,previous:null,stamp:-Infinity,seen:-Infinity,blockedUntil:-Infinity,legs:false};}
export function resetStanceGuard(s){Object.assign(s,createStanceGuard());}
export function updateStanceGuard(s,p,stamp,now=stamp,aspect=4/3){
 if(!Number.isFinite(stamp)||stamp<=s.stamp)return;
 const dt=stamp-s.stamp;s.stamp=stamp;
 if(![11,12,23,24].every(i=>good(p?.[i])))return;
 const shoulders=avg(p[11],p[12]),hips=avg(p[23],p[24]);
 const width=Math.max(.045,Math.hypot((p[11].x-p[12].x)*aspect,p[11].y-p[12].y),Math.abs(shoulders.y-hips.y)*.65);
 const knees=[25,26].every(i=>good(p[i]))?[(p[25].y-p[23].y)/width,(p[26].y-p[24].y)/width]:null;
 const ankles=[27,28].every(i=>good(p[i]))?[(p[27].y-p[23].y)/width,(p[28].y-p[24].y)/width]:null;
 const depth=[27,28].every(i=>good(p[i]))?[(p[27].z-p[23].z)*aspect/width,(p[28].z-p[24].z)*aspect/width]:null;
 const sample={x:hips.x*aspect,y:hips.y,width,knees,ankles,depth};
 s.legs=!!knees;s.seen=now;
 if(!s.base||!s.previous||dt>650){s.base=sample;s.previous=sample;return;}
 const b=s.base,prev=s.previous,scale=b.width;
 const delta=(a,c)=>a&&c?Math.abs((a[0]-a[1])-(c[0]-c[1])):0;
 const asym=Math.max(delta(knees,b.knees),delta(ankles,b.ankles),delta(depth,b.depth)*.75);
 const change=Math.max(delta(knees,prev.knees),delta(ankles,prev.ankles),delta(depth,prev.depth)*.75);
 const translation=Math.abs(sample.x-b.x)/scale;
 const scaleChange=Math.abs(sample.width/b.width-1);
 // Whole-body displacement and an asymmetrical leg lift suppress arm swing.
 // Symmetric crouch/standing and ordinary arm motion alone don't trip this.
 const moved=translation>.20||scaleChange>.15||
  Math.abs(sample.x-prev.x)/scale>.095||asym>.14||change>.10;
 if(moved)s.blockedUntil=now+420;
 if(!moved&&now>s.blockedUntil){
  // Track small changes but not an unintentional step as a new neutral.
  const f=.07;b.x+=(sample.x-b.x)*f;b.width+=(sample.width-b.width)*f;
  if(knees&&!b.knees)b.knees=knees;if(ankles&&!b.ankles)b.ankles=ankles;if(depth&&!b.depth)b.depth=depth;
 }else if(moved&&Math.abs(sample.x-prev.x)/scale<.025&&change<.035&&asym<.10){
  // When a user stops after repositioning, re-anchor without generating travel.
  b.x=sample.x;b.width=sample.width;
 }
 s.previous=sample;
}
export function stanceBlocked(s,now){return now-s.seen<400&&now<s.blockedUntil;}
