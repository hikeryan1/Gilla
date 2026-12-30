import test from 'node:test';
import assert from 'node:assert/strict';
import {createRenderBudget,stepRenderBudget,inferenceLimit} from '../performance-core.js';
test('retina screen begins with a bounded number of render pixels',()=>{
 const s=createRenderBudget(1366,1024,2);assert.ok(s.scale<=1&&1366*1024*s.scale**2<=851000);
});
test('sustained slow rendering reduces resolution, with a minimum and no every-frame churn',()=>{
 const s=createRenderBudget(1366,1024,2);let updates=0,t=0;for(let i=0;i<260;i++){t+=34;if(stepRenderBudget(s,34,t))updates++;}
 assert.ok(s.scale<=s.base-.1&&s.scale>=.5);assert.ok(updates<9);
});
test('distant hands retain more source pixels; heavy inference reduces input cost',()=>{
 assert.ok(inferenceLimit('hand',true,20)>inferenceLimit('hand',false,20));
 assert.ok(inferenceLimit('pose',true,20)<inferenceLimit('hand',true,20));
 assert.ok(inferenceLimit('hand',true,180)<inferenceLimit('hand',true,20));
});
