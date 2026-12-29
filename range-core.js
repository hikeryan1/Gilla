// Distance assist: inspect the entire camera frame for pose, and magnify a
// broad upper-body search region for hand inference only when a person is
// small in the frame. Results always map back to full-frame coordinates.
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
export const FULL_FRAME=Object.freeze({x:0,y:0,w:1,h:1});
const finitePoint=p=>p&&Number.isFinite(p.x+p.y);
const contains=(r,p,padX=0,padY=0)=>p.x-padX>=r.x&&p.x+padX<=r.x+r.w&&p.y-padY>=r.y&&p.y+padY<=r.y+r.h;
export function createRangeState(){return {distant:false,region:null,lastFull:-Infinity};}
export function isFullFrame(r){return !r||(r.x===0&&r.y===0&&r.w===1&&r.h===1);}
function full(state,now){state.lastFull=now;return FULL_FRAME;}
function fit(lo,hi,minSize){
 const size=clamp(Math.max(hi-lo,minSize),minSize,1);
 const start=clamp((lo+hi-size)*.5,0,1-size);
 return [start,size];
}
export function chooseTrackingRegion(state,frame,points,now,aspect=4/3,handCount=0){
 if(!frame||!finitePoint(frame.center)||!Number.isFinite(frame.span)||!Number.isFinite(frame.time)||now-frame.time>450||frame.span<.055){
  state.distant=false;state.region=null;return full(state,now);
 }
 // Hysteresis prevents zoom/normal thrashing as the user moves slightly.
 state.distant=state.distant?frame.span<.29:frame.span<.24;
 if(!state.distant){state.region=null;return full(state,now);}
 const span=frame.span,center=frame.center;
 const px=span*.42/Math.max(.5,aspect),py=span*.42;
 const anchors=(points||[]).filter(p=>finitePoint(p)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1);
 // Roughly four shoulder widths cover an extended pair of arms, including
 // up/down movement; live elbow and wrist anchors stretch the region as needed.
 const left=Math.min(center.x-span*2.10/aspect,...anchors.map(p=>p.x-px));
 const right=Math.max(center.x+span*2.10/aspect,...anchors.map(p=>p.x+px));
 const top=Math.min(center.y-span*1.82,...anchors.map(p=>p.y-py));
 const bottom=Math.max(center.y+span*2.18,...anchors.map(p=>p.y+py));
 const [x,w]=fit(left,right,.38),[y,h]=fit(top,bottom,.40);
 const candidate={x,y,w,h},prior=state.region;
 // Retain the search window while the person and extremities remain inside a
 // padded envelope. Moving targets can extend it immediately.
 const centerStable=prior&&contains(prior,center,Math.min(.06,span/aspect),Math.min(.06,span));
 const limbsStable=prior&&anchors.every(p=>contains(prior,p,px*.65,py*.65));
 const similar=prior&&Math.abs(prior.w-w)<.09&&Math.abs(prior.h-h)<.09&&Math.abs(prior.x-x)<.06&&Math.abs(prior.y-y)<.06;
 state.region=centerStable&&limbsStable&&similar?prior:candidate;
 // If hand tracking is incomplete, periodically inspect the whole frame.
 if(handCount<2&&now-state.lastFull>=1050)return full(state,now);
 if(state.region.w>.96&&state.region.h>.96)return full(state,now);
 return state.region;
}
export function pixelRegion(region,width,height){
 if(isFullFrame(region))return {sx:0,sy:0,sw:width,sh:height,region:FULL_FRAME};
 const sx=clamp(Math.floor(region.x*width),0,width-1),sy=clamp(Math.floor(region.y*height),0,height-1);
 const right=clamp(Math.ceil((region.x+region.w)*width),sx+1,width),bottom=clamp(Math.ceil((region.y+region.h)*height),sy+1,height);
 const sw=right-sx,sh=bottom-sy;
 return {sx,sy,sw,sh,region:{x:sx/width,y:sy/height,w:sw/width,h:sh/height}};
}
export function mapFrameLandmarks(landmarks,region){
 if(isFullFrame(region))return landmarks||[];
 return (landmarks||[]).map(hand=>hand.map(p=>({...p,x:region.x+p.x*region.w,y:region.y+p.y*region.h,z:p.z*region.w})));
}
export function handInputWidth(latency){return latency>140?512:latency>75?640:896;}
