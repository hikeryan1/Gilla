import test from 'node:test';
import assert from 'node:assert/strict';
import {openRearCamera,preferredRear,rearChoices} from '../camera-select-core.js';
const device=(id,label)=>({kind:'videoinput',deviceId:id,label});
const devices=[device('normal','Back Camera'),device('ultra','Back Ultra Wide Camera'),device('front','Front Camera')];
function mock({list=devices,fail=[],zoomMin=undefined,defaultId='normal'}={}){
 const opened=[],stopped=[],applied=[];
 return {opened,stopped,applied,enumerateDevices:async()=>list,getUserMedia:async({video})=>{
  const id=video.deviceId?.exact??defaultId;opened.push(id);
  if(fail.includes(id))throw Object.assign(new Error('Unavailable'),{name:'OverconstrainedError'});
  const d=list.find(d=>d.deviceId===id)||device(id,'Back Camera');
  let zoom=1;
  const t={label:d.label,stop(){stopped.push(id)},getSettings:()=>({deviceId:id,facingMode:id==='front'?'user':'environment',zoom}),getCapabilities:()=>Number.isFinite(zoomMin)?{zoom:{min:zoomMin,max:3}}:{},applyConstraints:async x=>{zoom=x.advanced[0].zoom;applied.push(zoom);}};
  return {getVideoTracks:()=>[t],getTracks:()=>[t]};
 }};
}
test('automatic selection prefers the separately exposed ultra-wide lens',async()=>{const m=mock();const r=await openRearCamera(m);assert.deepEqual(m.opened,['normal','ultra']);assert.deepEqual(m.stopped,['normal']);assert.equal(r.confirmedUltra,true);assert.equal(r.actualId,'ultra');});
test('fallback does not falsely claim the normal lens is ultra wide',async()=>{const m=mock({fail:['ultra']});const r=await openRearCamera(m);assert.equal(r.confirmedUltra,false);assert.equal(r.fallback,true);assert.deepEqual(m.opened,['normal','ultra','normal']);});
test('requests the minimum reported zoom when separate ultra camera is missing',async()=>{const m=mock({list:[devices[0]],zoomMin:.5});const r=await openRearCamera(m);assert.equal(r.reportedZoom,.5);assert.equal(r.confirmedUltra,true);assert.deepEqual(m.applied,[.5]);});
test('default zoom of 1 does not prove an ultra-wide optical lens',async()=>{const r=await openRearCamera(mock({list:[devices[0]],zoomMin:1}));assert.equal(r.atMinimum,true);assert.equal(r.confirmedUltra,false);});
test('manual rear camera selection is respected',async()=>{const m=mock();const r=await openRearCamera(m,'normal');assert.equal(r.actualId,'normal');assert.deepEqual(m.opened,['normal']);});
test('explicit front camera is excluded and rejected',async()=>{assert.equal(rearChoices(devices).length,2);assert.equal(preferredRear(devices).deviceId,'ultra');let m=mock();await assert.rejects(openRearCamera(m,'front'),/front camera/);assert.deepEqual(m.stopped,['front']);});
test('permission denial does not retry or request audio',async()=>{let count=0;const m={getUserMedia:async q=>{count++;assert.equal(q.audio,false);throw Object.assign(new Error('Denied'),{name:'NotAllowedError'});}};await assert.rejects(openRearCamera(m),{name:'NotAllowedError'});assert.equal(count,1);});
