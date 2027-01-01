export function createSandboxView(T,scene,objects){
 const meshes={};const shadowMaterial=new T.MeshBasicMaterial({color:'#3c3118',transparent:true,opacity:.16,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 for(const o of objects){
  const r=o.r,mat=new T.MeshStandardMaterial({color:o.color,roughness:.73});
  const geo=o.shape==='ball'?new T.SphereGeometry(r,20,14):o.shape==='cylinder'?new T.CylinderGeometry(r*.80,r*.86,r*2,18):new T.BoxGeometry(r*1.55,r*2,r*1.55);
  const mesh=new T.Mesh(geo,mat);scene.add(mesh);
  // A simple inset stripe makes each cylinder visually distinct.
  if(o.shape==='cylinder'){
   const band=new T.Mesh(new T.CylinderGeometry(r*.815,r*.825,r*.31,18),new T.MeshStandardMaterial({color:'#e2d5b6',roughness:.8}));band.position.y=.22*r;mesh.add(band);
  }
  const shadow=new T.Mesh(new T.CircleGeometry(r*1.02,24),shadowMaterial);shadow.rotation.x=-Math.PI/2;scene.add(shadow);
  meshes[o.id]={mesh,shadow};
 }
 return {update(objects,targets={},elevation=()=>0,groundElevation=elevation){for(const o of objects){const {mesh,shadow}=meshes[o.id];const target=o.id===targets.left||o.id===targets.right;mesh.material.emissive.set(target?'#e0ca75':'#000000');mesh.material.emissiveIntensity=target?.46:0;mesh.position.set(o.pos.x,o.pos.y+elevation(o),o.pos.z);mesh.rotation.set(o.shape==='ball'?o.spin:0,o.spin*.35,0);shadow.position.set(o.pos.x,.009+groundElevation(o),o.pos.z);shadow.visible=o.pos.y<2.9;shadow.scale.setScalar(1+Math.min(.4,(o.pos.y-o.r)*.15));}}};
}
