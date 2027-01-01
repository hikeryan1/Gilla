import test from 'node:test';
import assert from 'node:assert/strict';
import {createGripToggle,stepGripToggle} from '../joy-grip-toggle.js';
const raw=(left=false,right=false)=>({left,right,available:{left:true,right:true}});
test('independent pressed-edge toggles persist on release and clear on disconnect',()=>{
 const s=createGripToggle();stepGripToggle(s,raw());
 assert.equal(stepGripToggle(s,raw(true)).left,true);assert.equal(stepGripToggle(s,raw(true)).left,true);
 assert.equal(stepGripToggle(s,raw()).left,true);assert.equal(stepGripToggle(s,raw(false,true)).right,true);
 stepGripToggle(s,raw());assert.equal(stepGripToggle(s,raw(true)).left,false);assert.equal(s.closed.right,true);
 assert.equal(stepGripToggle(s,{}).right,false);
});
test('virtual keys toggle immediately, while a held input on reconnect does not',()=>{
 const s=createGripToggle(),p=raw(true);assert.equal(stepGripToggle(s,p,true,p).left,true);
 assert.equal(stepGripToggle(s,p,false).left,false);assert.equal(stepGripToggle(s,p,true).left,false);
});
