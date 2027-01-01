// Original non-graphic fur/mask palette for the imported Grinner. Coordinates
// are in the supplied mesh's rest space (Z up, -Y forward).
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function hunterColorWeights(x,y,z){
 const front=smooth(.40,.55,-y),head=smooth(1.24,1.42,z),side=1-smooth(.13,.195,Math.abs(x));
 const mask=front*head*side;
 // Dark, stylized eye patches and mouth within an intact pale facial mask.
 const eye=Math.hypot((Math.abs(x)-.067)/.057,(z-1.525)/.072);
 const mouth=Math.hypot(x/.105,(z-1.355)/.050);
 const dark=Math.max((1-smooth(.72,1.22,eye))*front*head,(1-smooth(.75,1.25,mouth))*front*side);
 const hand=(1-smooth(.17,.46,z))*smooth(.20,.31,Math.abs(x));
 const chest=smooth(.14,.30,-y)*smooth(.08,.17,.18-Math.abs(x))*smooth(.98,1.12,z)*(1-smooth(1.30,1.40,z));
 const shade=.94+.055*Math.sin(x*91+y*51+z*63)*Math.sin(x*37-y*73+z*47);
 return {mask,dark,hand,chest,shade};
}
export function colorHunterMesh(T,mesh){
 const a=mesh.geometry.attributes.position,colors=new Float32Array(a.count*3);
 const fur=new T.Color('#995c39'),face=new T.Color('#cbb99a'),chestColor=new T.Color('#bc926b'),deep=new T.Color('#352821'),handColor=new T.Color('#4e3526'),c=new T.Color();
 for(let i=0;i<a.count;i++){
  const {mask,dark,hand,chest,shade}=hunterColorWeights(a.getX(i),a.getY(i),a.getZ(i));
  c.copy(fur).lerp(chestColor,chest*.72).lerp(handColor,hand*.9).lerp(face,mask).lerp(deep,dark*.96).multiplyScalar(shade);
  colors.set([c.r,c.g,c.b],i*3);
 }
 mesh.geometry.setAttribute('color',new T.BufferAttribute(colors,3));
 // Subtle, original grayscale surface grain; no original injury texture.
 const size=128,texels=new Uint8Array(size*size*4);let seed=0x731c4f;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const v=Math.round(218+(seed/4294967296-.5)*34+6*Math.sin(x*.8+Math.sin(y*.13)*2));const i=(y*size+x)*4;texels.set([v,v,v,255],i);}
 const grain=new T.DataTexture(texels,size,size,T.RGBAFormat);grain.colorSpace=T.SRGBColorSpace;grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(3,3);grain.magFilter=T.LinearFilter;grain.minFilter=T.LinearMipmapLinearFilter;grain.generateMipmaps=true;grain.needsUpdate=true;
 const material=new T.MeshStandardMaterial({color:0xffffff,map:grain,vertexColors:true,roughness:.94,metalness:0,side:T.FrontSide});
 mesh.material=material;return material;
}
