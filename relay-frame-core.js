// Separate real elapsed simulation time from rendering cadence.
// Limit catch-up after a long suspension, and integrate in safe substeps.
export function frameTiming(now,previous,{maxCatchup=.25,maxStep=.045}={}){
 const raw=Number.isFinite(previous)&&Number.isFinite(now)?Math.max(0,(now-previous)/1000):0;
 const dt=Math.min(maxCatchup,raw);
 const count=Math.max(1,Math.ceil(dt/maxStep));
 return {raw,dt,steps:Array(count).fill(dt/count)};
}

// Preserve capture observations arriving between graphics frames. A delayed
// observation may be consumed at the start of the frame, never replayed
// repeatedly or integrated for more than the bounded real elapsed time.
export function motionTimeline(now,elapsed,samples=[],previous=null,current=null){
 const from=now-Math.max(0,elapsed)*1000,steps=[];
 let cursor=from,tracks=previous,seen=-Infinity;
 const advance=end=>{
  const milliseconds=Math.max(0,end-cursor),duration=milliseconds/1000;
  if(duration>0){const count=Math.max(1,Math.ceil(duration/.035));for(let i=1;i<=count;i++)steps.push({dt:duration/count,at:cursor+milliseconds*i/count,tracks});}
  cursor=end;
 };
 for(const sample of [...samples].sort((a,b)=>a.at-b.at)){
  if(!Number.isFinite(sample.at)||sample.at>now||now-sample.at>150||sample.at<=seen)continue;seen=sample.at;
  advance(Math.max(cursor,sample.at));
  tracks=sample.tracks;steps.push({dt:0,at:sample.at,tracks,trigger:sample.trigger,capture:true});
 }
 tracks=current;advance(now);
 if(!steps.length||steps.at(-1).tracks!==current)steps.push({dt:0,at:now,tracks:current});
 return steps;
}
