import {stepHunter as defaultAdvance} from './halls-hunter-core.js?v=53';
// Human-like habits layered over the hunter. It only uses what the hunter itself
// has seen or heard (lastSeen, estimate, investigation), never the player's position.
export function createMind(random=Math.random){
 const memory=[]; // places it has seen you, kept between rounds
 let m;const fresh=()=>m={mode:'patrol',t:0,freeze:0,anger:0,calm:0,known:null,back:null,nextHunch:15,nextListen:4};
 fresh();
 function remember(p){
  const near=memory.find(q=>q.level===p.level&&Math.hypot(q.x-p.x,q.z-p.z)<4);
  if(near)near.weight++;else memory.push({x:p.x,z:p.z,level:p.level,weight:1});
  memory.sort((a,b)=>b.weight-a.weight);memory.length=Math.min(memory.length,12);
 }
 // A walkable spot close to a guess.
 function spot(h,x,z,level){
  let best=null,bd=3.5;const g=h.grids[level];
  g?.cells.forEach((c,i)=>{const d=Math.hypot(c.x-x,c.z-z);if(g.valid[i]&&d<bd){bd=d;best=c;}});
  return best&&{x:best.x,z:best.z,y:0,level};
 }
 function go(h,target,seconds){h.mode='investigate';h.investigation={target,until:h.elapsed+seconds,reason:'hunch'};h.searchPlan=null;h.lookUntil=0;h.path=[];h.repath=0;h.routeKey='';}
 function step(h,args,advance=defaultAdvance){
  if(typeof advance!=='function')advance=defaultAdvance;
  if(h.elapsed<m.t)fresh();
  // A moment of surprise when it first spots you.
  if(m.freeze>0&&args.active!==false){m.freeze-=args.dt;h.speed=0;return h;}
  advance(h,args);
  const now=h.elapsed,was=m.mode;m.t=now;
  if(args.active===false||h.caught)return h;
  if(h.mode==='chase'){
   if(h.lastSeen)m.known={...h.lastSeen};
   if(was!=='chase'){if(m.known)remember(m.known);if(was==='patrol')m.freeze=.25+random()*.35;m.back=null;}
   m.calm=now+20;
  }else if(was==='chase'&&h.mode==='investigate'&&m.known){
   m.anger=Math.min(4,m.anger+1);remember(m.known);
   // Sometimes try to get ahead of where you were heading.
   const speed=Math.hypot(h.estimate.x,h.estimate.z);
   if(speed>1&&random()<.4+m.anger*.1){
    const q=spot(h,m.known.x+h.estimate.x/speed*8,m.known.z+h.estimate.z/speed*8,m.known.level);
    if(q){go(h,q,16);h.jumpCooldown=0;}
   }
  }else if(h.mode==='patrol'){
   if((was==='search'||was==='investigate')&&m.known&&random()<.65)m.back={at:now+6+random()*8,p:m.known};
   if(m.back&&now>=m.back.at){const q=spot(h,m.back.p.x,m.back.p.z,m.back.p.level);m.back=null;if(q)go(h,q,18);}
   else if(now>=m.nextHunch){
    m.nextHunch=now+14+random()*14;
    if(memory.length&&random()<.5){const p=memory[Math.floor(random()*random()*memory.length)],q=spot(h,p.x,p.z,p.level);if(q)go(h,q,18);}
   }
   if(now>m.calm)m.anger=0;
  }
  // Stop and listen now and then.
  if((h.mode==='search'||h.mode==='patrol')&&now>=m.nextListen){
   m.nextListen=now+5+random()*7;
   if(random()<.4){h.lookUntil=now+1.4+random()*1.4;h.lookYaw=h.yaw+(random()-.5)*2.4;}
  }
  m.mode=h.mode;return h;
 }
 return {step,memory,get mood(){return m.mode==='chase'?'aggressive':m.anger>1?'frustrated':m.mode==='patrol'?'calm':'suspicious';}};
}
