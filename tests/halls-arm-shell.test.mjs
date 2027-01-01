import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {gunzipSync} from 'node:zlib';
import {buildArmShell} from '../halls-arm-shell.js';
import {hunterColorWeights} from '../halls-hunter-color.js';
function data(){
 const b=gunzipSync(readFileSync(new URL('../assets/models/player.glb.gz',import.meta.url))),length=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+length)),bin=b.subarray(28+length);
 function access(id){const a=j.accessors[id],v=j.bufferViews[a.bufferView],dims={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],bytes={5121:1,5123:2,5125:4,5126:4}[a.componentType],offset=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||dims*bytes;
  const result=[];for(let i=0;i<a.count;i++)for(let k=0;k<dims;k++){const loc=offset+i*stride+k*bytes;result.push(a.componentType===5126?bin.readFloatLE(loc):a.componentType===5121?bin.readUInt8(loc):a.componentType===5123?bin.readUInt16LE(loc):bin.readUInt32LE(loc));}return result;}
 const mesh=j.meshes[1].primitives[0],a=mesh.attributes;
 return {positions:access(a.POSITION),normals:access(a.NORMAL),uvs:access(a.TEXCOORD_0),joints:access(a.JOINTS_0),weights:access(a.WEIGHTS_0),indices:access(mesh.indices),boneNames:j.skins[0].joints.map(i=>j.nodes[i].name)};
}
test('actual supplied player mesh has two sealed shoulder caps with no torso weights',()=>{
 const d=data(),s=buildArmShell(d);
 assert.equal(s.caps.length,2);assert(s.caps.every(c=>c.vertices>60));
 assert(s.indices.length>10000);assert(s.positions.length===s.normals.length);
 const allowed=new Set(['upperarm_L','forearm_L','hand_L','upperarm_R','forearm_R','hand_R'].map(n=>d.boneNames.indexOf(n)));
 for(let i=0;i<s.joints.length;i+=4){assert(Math.abs(s.weights.slice(i,i+4).reduce((a,b)=>a+b,0)-1)<1e-6);for(let k=0;k<4;k++)if(s.weights[i+k]>1e-8)assert(allowed.has(s.joints[i+k]));}
 // Weld by geometric position so UV seams do not count as holes.
 const key=i=>s.positions.slice(i*3,i*3+3).map(x=>Math.round(x*1e6)).join(',');
 const edges=new Map();for(let i=0;i<s.indices.length;i+=3){const f=s.indices.slice(i,i+3).map(key);for(let k=0;k<3;k++){const a=f[k],b=f[(k+1)%3];if(a===b)continue;const key=[a,b].sort().join('|');edges.set(key,(edges.get(key)||0)+1);}}
 const open=[...edges.values()].filter(n=>n===1).length;
 assert.equal(open,0,'open geometric edges');
});
test('hunter color regions distinguish pale face, dark eye accents, warm fur and hands',()=>{
 assert(hunterColorWeights(0,-.60,1.60).mask>.9);
 assert(hunterColorWeights(.067,-.61,1.525).dark>.9);
 assert(hunterColorWeights(.34,-.28,.75).mask<.01);
 assert(hunterColorWeights(.34,-.62,.12).hand>.9);
});
