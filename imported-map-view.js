// Uses the user's authorized GLB mesh, materials, UVs and baked vertex
// lighting. Static batches are prepacked from the original mesh.
import {IMPORTED_MAP_INFO} from './imported-map-core.js?v=91';
import {resizeMapFeatures} from './imported-map-features.js?v=50';
import {preserveFurnitureSize} from './imported-map-layout.js?v=50';
export async function loadImportedMap(T,scene,renderer,progress=()=>{}){
 const {GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js');
 const count=IMPORTED_MAP_INFO.parts;
 let completed=0;
 const parts=await Promise.all(Array.from({length:count},async(_,i)=>{
  const url=new URL('./assets/maps/backrooms.glb.gz.'+String(i).padStart(2,'0')+'?v=45',import.meta.url),res=await fetch(url);
  if(!res.ok)throw Error('Map download part '+i+' ('+res.status+')');
  const data=await res.arrayBuffer();progress(++completed,count);return data;
 }));
 if(!globalThis.DecompressionStream)throw Error('This browser cannot decompress the supplied map');
 const bytes=await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const gltf=await new GLTFLoader().parseAsync(bytes,'');
 const map=gltf.scene;
 map.scale.set(...IMPORTED_MAP_INFO.renderScale);
 const worldUnits=IMPORTED_MAP_INFO.sourceRenderScale.map(s=>s*.001);
 map.traverse(o=>{
  if(!o.isMesh||!o.geometry?.attributes?.position)return;
  const attr=o.geometry.attributes.position;
  resizeMapFeatures(o.material.name,attr.array,worldUnits);
  preserveFurnitureSize(o.material.name,attr.array,worldUnits);
  attr.needsUpdate=true;o.geometry.computeBoundingBox();o.geometry.computeBoundingSphere();
 });
 // Preserve the original baked colors; local lights illuminate the actors.
 // Source surfaces are unlit and intentionally keep their original shading.
 map.traverse(o=>{if(!o.isMesh)return;const mats=Array.isArray(o.material)?o.material:[o.material];for(const m of mats)if(m.map){m.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());m.map.needsUpdate=true;}o.castShadow=false;o.receiveShadow=false;});
 scene.add(map);scene.background=new T.Color('#8b805a');scene.fog=new T.FogExp2('#8b805a',.009);
 const hemi=new T.HemisphereLight('#fff4d6','#575136',1.36);scene.add(hemi);
 const lamps=Array.from({length:3},()=>{const l=new T.PointLight('#fff4c9',0,12,2);scene.add(l);return l;});
 const fixtures=IMPORTED_MAP_INFO.lamps.map(([x,y,z],i)=>({x,y:y-.12,z,i}));let nearby=[],last=-Infinity;
 function update(p,t,flicker=true,yaw=0){
  if(t-last>260||!nearby.length){last=t;nearby=fixtures.map(f=>({f,d:Math.hypot(f.x-p.x,f.z-p.z)})).sort((a,b)=>a.d-b.d).slice(0,3);}
  for(let i=0;i<lamps.length;i++){const l=lamps[i],q=nearby[i];if(!q){l.intensity=0;continue;}const f=q.f;l.position.set(f.x,f.y,f.z);
   const pulse=flicker&&f.i%13===0?.64+.36*Math.sin(t*.011+f.i)*Math.sin(t*.011+f.i):1;l.intensity=16*pulse;}
  const q=nearby[0],d=q?.d??12,pan=q?Math.max(-1,Math.min(1,((q.f.x-p.x)*Math.cos(yaw)-(q.f.z-p.z)*Math.sin(yaw))/8)):0;
  return {distance:d,light:flicker&&q&&q.f.i%13===0?.76:1,pan};
 }
 return {map,update};
}
