import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
function read(name){
 const b=gunzipSync(readFileSync(new URL('../assets/models/'+name+'.glb.gz',import.meta.url)));assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(8),b.length);
 const length=b.readUInt32LE(12),json=JSON.parse(b.subarray(20,20+length));const binary=b.subarray(28+length);assert(json.bufferViews.every(v=>(v.byteOffset||0)+v.byteLength<=binary.length));return json;
}
test('player retains every supplied animation and complete skinned arm chains',()=>{
 const d=read('player');assert.deepEqual(d.animations.map(a=>a.name),['Idle','Walk','Run','Look_Around','Talk_Quiet','Talk_Normal','Talk_Loud']);
 for(const s of ['L','R'])for(const part of ['upperarm','forearm','hand'])assert(d.nodes.some(n=>n.name===part+'_'+s));assert(d.images.length===2);
});
test('hunter keeps the original rig and only non-graphic locomotion clips',()=>{
 const d=read('monster');assert.deepEqual(d.animations.map(a=>a.name),['Idle','Walk','Run']);assert(d.skins[0].joints.length>=30);assert(!d.images);assert(!d.materials[0].pbrMetallicRoughness.baseColorTexture);
});
