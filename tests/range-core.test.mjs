import test from 'node:test';
import assert from 'node:assert/strict';
import {createRangeState,chooseTrackingRegion,pixelRegion,mapFrameLandmarks,handInputWidth,FULL_FRAME,isFullFrame} from '../range-core.js';

const frame=(span,time=100,x=.5,y=.48)=>({span,time,center:{x,y}});
test('normal distance uses entire image; distant person receives a larger effective hand search',()=>{
 const state=createRangeState();
 assert.deepEqual(chooseTrackingRegion(state,frame(.32),[],100,4/3,2),FULL_FRAME);
 const crop=chooseTrackingRegion(state,frame(.13,200),[],200,4/3,2);
 assert.ok(crop.w<.55&&crop.h<.65);
 assert.ok(crop.x<.5&&crop.x+crop.w>.5&&crop.y<.48&&crop.y+crop.h>.48);
});
test('large arm motions expand the search to include wrists near both image edges',()=>{
 const state=createRangeState(),wrists=[{x:.02,y:.11},{x:.98,y:.90}];
 const r=chooseTrackingRegion(state,frame(.14),wrists,100,4/3,2);
 for(const wrist of wrists){assert.ok(wrist.x>=r.x&&wrist.x<=r.x+r.w&&wrist.y>=r.y&&wrist.y<=r.y+r.h);}
});
test('distance assist searches whole sensor periodically when hands are missing',()=>{
 const state=createRangeState();
 assert.ok(isFullFrame(chooseTrackingRegion(state,frame(.13,100),[],100,4/3,0)));
 assert.ok(!isFullFrame(chooseTrackingRegion(state,frame(.13,200),[],200,4/3,0)));
 assert.ok(isFullFrame(chooseTrackingRegion(state,frame(.13,1200),[],1200,4/3,0)));
 assert.ok(!isFullFrame(chooseTrackingRegion(state,frame(.13,1300),[],1300,4/3,0)));
});
test('stale torso estimate returns to the full image instead of capturing an outdated region',()=>{
 const state=createRangeState();
 chooseTrackingRegion(state,frame(.13),[],100,4/3,2);
 assert.ok(isFullFrame(chooseTrackingRegion(state,frame(.13),[],700,4/3,2)));
});
test('distance assist has hysteresis rather than constantly switching modes',()=>{
 const state=createRangeState();
 chooseTrackingRegion(state,frame(.23),[],100,4/3,2);
 assert.equal(state.distant,true);
 chooseTrackingRegion(state,frame(.26,200),[],200,4/3,2);
 assert.equal(state.distant,true);
 chooseTrackingRegion(state,frame(.31,300),[],300,4/3,2);
 assert.equal(state.distant,false);
});
test('exact pixel crop mapping preserves full-frame landmark location and width-relative depth',()=>{
 const rect=pixelRegion({x:.21,y:.15,w:.52,h:.49},1280,960);
 const desired={x:.50,y:.33,z:-.10,visibility:.91};
 const p={x:(desired.x-rect.region.x)/rect.region.w,y:(desired.y-rect.region.y)/rect.region.h,z:desired.z/rect.region.w,visibility:.91};
 const q=mapFrameLandmarks([[p]],rect.region)[0][0];
 for(const key of ['x','y','z','visibility'])assert.ok(Math.abs(q[key]-desired[key])<1e-9);
 assert.deepEqual(mapFrameLandmarks([[desired]],FULL_FRAME),[[desired]]);
});
test('pixel region remains in bounds with fractional dimensions, even at frame edges',()=>{
 const {sx,sy,sw,sh}=pixelRegion({x:.75,y:.63,w:.25,h:.37},641,479);
 assert.equal(sx+sw,641);assert.equal(sy+sh,479);assert.ok(sw>0&&sh>0);
});
test('input resolution adapts to latency without reverting to old very low input sizes',()=>{
 assert.equal(handInputWidth(20),896);assert.equal(handInputWidth(90),640);assert.equal(handInputWidth(190),512);
});
