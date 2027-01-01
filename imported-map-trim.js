// Remove selected source mesh index spans from the existing static batches.
// No geometry, wall, texture, or cached asset has to be downloaded again.
export function trimBatchIndex(source,record){
 if(!record)return source;
 if(source.length!==record.count)throw Error('Map furniture batch size mismatch');
 let end=0,removed=0;
 for(const [a,b] of record.remove){
  if(!Number.isInteger(a)||!Number.isInteger(b)||a%3||b%3||a<end||b<=a||b>source.length)throw Error('Invalid furniture triangle span');
  removed+=b-a;end=b;
 }
 const result=new source.constructor(source.length-removed);
 let offset=0,read=0;
 for(const [a,b] of record.remove){result.set(source.subarray(read,a),offset);offset+=a-read;read=b;}
 result.set(source.subarray(read),offset);
 return result;
}
export function trimFurnitureMeshes(T,map,trim){
 const seen=new Set();
 map.traverse(o=>{
  if(!o.isMesh)return;
  const name=o.material?.name,record=trim[name];if(!record)return;
  if(seen.has(name)||!o.geometry.index)throw Error('Unexpected furniture batch '+name);
  const index=trimBatchIndex(o.geometry.index.array,record);
  o.geometry.setIndex(new T.BufferAttribute(index,1));
  o.geometry.setDrawRange(0,index.length);
  if(!index.length)o.visible=false;
  seen.add(name);
 });
 for(const name of Object.keys(trim))if(!seen.has(name))throw Error('Missing furniture batch '+name);
}
