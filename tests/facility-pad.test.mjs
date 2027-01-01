import test from 'node:test';
import assert from 'node:assert/strict';
import {readGamepads} from '../controller-test-core.js';
import {matchingDevice,learnBinding} from '../joy-pad-core.js';
import {FACILITY_CONTROLS,facilityBindings,facilityValue,mappingCandidates,applyFacilityBinding} from '../facility-pad-core.js';
function pad(id='Joy-Con (L/R) Extended Gamepad',press=[],mapping=''){return readGamepads([{id,index:0,mapping,axes:[0,0,0,0],buttons:Array.from({length:17},(_,i)=>({pressed:press.includes(i),value:Number(press.includes(i))}))}]);}
const value=(ds,b,name)=>facilityValue(matchingDevice(ds,b[name]),b[name]);
test('paired iPad Joy-Cons match the reported physical A and B mapping',()=>{
 let ds=pad(undefined,[0]),b=facilityBindings(ds);assert.equal(b.interact.index,0);assert.equal(b.crouch.index,1);assert.equal(value(ds,b,'interact'),1);assert.equal(value(ds,b,'crouch'),0);
 ds=pad(undefined,[1]);b=facilityBindings(ds);assert.equal(value(ds,b,'interact'),0);assert.equal(value(ds,b,'crouch'),1);
});
test('other standard gamepads retain prior mapping',()=>{const ds=pad('Standard Controller',[1],'standard'),b=facilityBindings(ds);assert.equal(b.interact.index,1);assert.equal(b.crouch.index,0);assert.equal(value(ds,b,'interact'),1);});
test('custom face-button mapping takes precedence and automatically swaps conflicting face controls',()=>{
 const ds=pad(),current=facilityBindings(ds),saved={};
 applyFacilityBinding(saved,'interact',current.crouch,current);
 const b=facilityBindings(ds,saved);assert.equal(b.interact.index,1);assert.equal(b.crouch.index,0);
});
test('A can be learned even if the physical input was assigned to B by default',()=>{
 const base=pad(),pressed=pad(undefined,[1]),current=facilityBindings(base),c=FACILITY_CONTROLS.find(c=>c.name==='interact');
 assert.equal(learnBinding(c,base,base,pressed,mappingCandidates(current,c.name)).index,1);
});
test('unknown raw controllers are not guessed, and previously mapped raw buttons remain supported',()=>{
 const ds=pad('Joy-Con (R) Gamepad',[8]),b=facilityBindings(ds);assert.equal(b.interact,undefined);assert.equal(b.crouch,undefined);
 const saved={interact:{kind:'button',index:8,id:ds[0].id,key:ds[0].key}};assert.equal(value(ds,facilityBindings(ds,saved),'interact'),1);
});
