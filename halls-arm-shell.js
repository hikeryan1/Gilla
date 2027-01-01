// Closed first-person arm shells from the provided skinned mesh. Slice each
// arm at a true rest-pose plane rather than discarding weight-selected faces.
const CUT=.185,EPS=1e-6;
const norm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const key=p=>p.map(x=>Math.round(x/EPS)).join(',');
export function buildArmShell({positions,normals,uvs,joints,weights,indices,boneNames}){
 const out={positions:[],normals:[],uvs:[],joints:[],weights:[],indices:[],caps:[]};
 function emit(v){const i=out.positions.length/3;out.positions.push(...v.p);out.normals.push(...v.n);out.uvs.push(...v.uv);out.joints.push(...v.j);out.weights.push(...v.w);return i;}
 function read(i,arm,allowed){
  const p=positions.slice(i*3,i*3+3),n=normals.slice(i*3,i*3+3),uv=uvs.slice(i*2,i*2+2);
  const map=new Map();for(let k=0;k<4;k++){let j=joints[4*i+k];if(!allowed.has(j))j=arm;map.set(j,(map.get(j)||0)+weights[4*i+k]);}
  return {p:[...p],n:[...n],uv:[...uv],...pack(map,arm)};
 }
 function pack(map,arm){let pair=[...map].filter(e=>e[1]>1e-8).sort((a,b)=>b[1]-a[1]).slice(0,4);if(!pair.length)pair=[[arm,1]];const sum=pair.reduce((s,a)=>s+a[1],0);while(pair.length<4)pair.push([arm,0]);return {j:pair.map(x=>x[0]),w:pair.map(x=>x[1]/sum)};}
 for(const [sign,side] of [[1,'L'],[-1,'R']]){
  const arm=boneNames.indexOf('upperarm_'+side),allowed=new Set(['upperarm_','forearm_','hand_'].map(n=>boneNames.indexOf(n+side)));
  if(arm<0||allowed.has(-1))throw Error('Missing arm skeleton');
  const originals=new Map(),crossings=new Map(),boundary=new Map(),adj=new Map();
  const get=i=>{if(!originals.has(i)){const v=read(i,arm,allowed);originals.set(i,{...v,id:emit(v)});}return originals.get(i);};
  // Intersection vertices are cached by their source edge so adjacent faces
  // share exactly the same point and the same retargeted skin weights.
  function intersect(i,j){const edge=[i,j].sort((a,b)=>a-b).join(':');if(crossings.has(edge))return crossings.get(edge);
   const a=read(i,arm,allowed),b=read(j,arm,allowed),t=(sign*CUT-a.p[0])/(b.p[0]-a.p[0]),p=mix(a.p,b.p,t);p[0]=sign*CUT;
   // The entire cap seam belongs to the upper arm, not the torso.
   const v={p,n:norm(mix(a.n,b.n,t)),uv:mix(a.uv,b.uv,t),j:[arm,arm,arm,arm],w:[1,0,0,0]};const q={...v,id:emit(v),key:key(p)};crossings.set(edge,q);if(!boundary.has(q.key))boundary.set(q.key,q);return q;
  }
  const edgeConnect=(a,b)=>{if(a===b)return;if(!adj.has(a))adj.set(a,new Set());if(!adj.has(b))adj.set(b,new Set());adj.get(a).add(b);adj.get(b).add(a);};
  for(let k=0;k<indices.length;k+=3){
   const ids=[indices[k],indices[k+1],indices[k+2]],inside=ids.map(i=>sign*positions[i*3]>=CUT);
   if(!inside.some(Boolean))continue;const poly=[],cut=[];
   for(let a=0;a<3;a++){const b=(a+1)%3;if(inside[a])poly.push(get(ids[a]));if(inside[a]!==inside[b]){const v=intersect(ids[a],ids[b]);poly.push(v);cut.push(v.key);}}
   for(let i=1;i<poly.length-1;i++)out.indices.push(poly[0].id,poly[i].id,poly[i+1].id);
   if(cut.length===2)edgeConnect(cut[0],cut[1]);
  }
  // UV seams can duplicate positions; the geometric seam is assembled by
  // position into a closed loop, then a rounded upper-arm cap is stitched on.
  const unseen=new Set(adj.keys());let loops=0;
  while(unseen.size){
   const start=unseen.values().next().value,loop=[];let prev=null,cur=start;
   do{if(!unseen.has(cur)||adj.get(cur)?.size!==2)throw Error('Invalid arm boundary');unseen.delete(cur);loop.push(boundary.get(cur));const next=[...adj.get(cur)].find(k=>k!==prev);prev=cur;cur=next;}while(cur!==start);
   if(loop.length<3)throw Error('Arm cut too small');loops++;
   const center=[sign*CUT,0,0];for(const v of loop){center[1]+=v.p[1]/loop.length;center[2]+=v.p[2]/loop.length;}
   let orientation=0;for(let i=0;i<loop.length;i++){const a=loop[i].p,b=loop[(i+1)%loop.length].p;orientation+=(a[1]-center[1])*(b[2]-center[2])-(a[2]-center[2])*(b[1]-center[1]);}
   if(orientation*sign>0)loop.reverse();
   const width=Math.max(...loop.map(v=>Math.hypot(v.p[1]-center[1],v.p[2]-center[2]))),depth=Math.min(.09,width*.74);
   // Closed domed end. Duplicate seam positions only for clean cap normals
   // and UVs; the connected geometric surface has no holes.
   const rings=[],avgUV=loop.reduce((a,v)=>[a[0]+v.uv[0]/loop.length,a[1]+v.uv[1]/loop.length],[0,0]);
   for(let r=0;r<4;r++){
    const angle=r*Math.PI/8,rad=Math.cos(angle),inset=Math.sin(angle);
    rings.push(loop.map(v=>{const dy=v.p[1]-center[1],dz=v.p[2]-center[2],radial=norm([0,dy,dz]);
     const p=[sign*(CUT-depth*inset),center[1]+dy*rad,center[2]+dz*rad],n=r===0?norm(v.n):norm([-sign*inset,radial[1]*rad,radial[2]*rad]);
     return emit({p,n,uv:mix(v.uv,avgUV,inset*.7),j:[arm,arm,arm,arm],w:[1,0,0,0]});}));
   }
   const tip=emit({p:[sign*(CUT-depth),center[1],center[2]],n:[-sign,0,0],uv:avgUV,j:[arm,arm,arm,arm],w:[1,0,0,0]});
   for(let r=0;r<rings.length-1;r++)for(let i=0;i<loop.length;i++){const j=(i+1)%loop.length;out.indices.push(rings[r][i],rings[r][j],rings[r+1][j],rings[r][i],rings[r+1][j],rings[r+1][i]);}
   const last=rings.at(-1);for(let i=0;i<loop.length;i++)out.indices.push(last[i],last[(i+1)%loop.length],tip);
   out.caps.push({side,vertices:loop.length});
  }
  if(loops!==1)throw Error('Expected one closed shoulder seam per arm');
 }
 return out;
}
