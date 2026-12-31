// Separate real elapsed simulation time from rendering cadence.
// Limit catch-up after a long suspension, and integrate in safe substeps.
export function frameTiming(now,previous,{maxCatchup=.25,maxStep=.045}={}){
 const raw=Number.isFinite(previous)&&Number.isFinite(now)?Math.max(0,(now-previous)/1000):0;
 const dt=Math.min(maxCatchup,raw);
 const count=Math.max(1,Math.ceil(dt/maxStep));
 return {raw,dt,steps:Array(count).fill(dt/count)};
}
