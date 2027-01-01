import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';import {createHash} from 'node:crypto';
function read(name){
 const b=gunzipSync(readFileSync(new URL('../assets/models/'+name+'.glb.gz',import.meta.url)));assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(8),b.length);
 const length=b.readUInt32LE(12),json=JSON.parse(b.subarray(20,20+length));const binary=b.subarray(28+length);assert(json.bufferViews.every(v=>(v.byteOffset||0)+v.byteLength<=binary.length));return {json,binary};
}
test('player retains every supplied animation and complete skinned arm chains',()=>{
 const {json:d}=read('player');assert.deepEqual(d.animations.map(a=>a.name),['Idle','Walk','Run','Look_Around','Talk_Quiet','Talk_Normal','Talk_Loud']);
 for(const s of ['L','R'])for(const part of ['upperarm','forearm','hand'])assert(d.nodes.some(n=>n.name===part+'_'+s));assert(d.images.length===2);
});
test('hunter keeps the exact supplied geometry, UV layout, skin and locomotion data with albedo',()=>{
 const {json:d,binary}=read('monster');assert.deepEqual(d.animations.map(a=>a.name),['Idle','Walk','Run']);assert(d.skins[0].joints.length>=30);
 const get=id=>{const v=d.bufferViews[d.accessors[id].bufferView];return binary.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);};
 const mesh=d.meshes[0].primitives[0],hash=createHash('sha256');
 for(const k of Object.keys(mesh.attributes).sort())hash.update(get(mesh.attributes[k]));hash.update(get(mesh.indices));for(const s of d.skins)hash.update(get(s.inverseBindMatrices));
 assert.equal(hash.digest('hex'),'1fc4bbecc114c55534d01ea94609c68de1e181c0b1d4fcf65cb0baf1839ce4bf');
 const anim=createHash('sha256');for(const a of d.animations)for(const s of a.samplers){anim.update(get(s.input));anim.update(get(s.output));}
 assert.equal(anim.digest('hex'),'3fa522443389396dcba80ea48da7ff0461a5c423a09536a67068cbbb0e2c115b');
 const tex=d.materials[0].pbrMetallicRoughness.baseColorTexture;assert.equal(tex.index,0);assert.equal(d.images[0].mimeType,'image/jpeg');const view=d.bufferViews[d.images[0].bufferView];assert.equal(binary.readUInt16BE(view.byteOffset||0),0xffd8);assert(view.byteLength>100000);
});
