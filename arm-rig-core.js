// Preserve the observed shoulder/elbow/wrist triangle while retargeting
// onto the actual visible avatar wrist. No fixed elbow bend or side bias.
const V=(x=0,y=0,z=0)=>({x,y,z});
const sub=(a,b)=>V(a.x-b.x,a.y-b.y,a.z-b.z);
const add=(a,b)=>V(a.x+b.x,a.y+b.y,a.z+b.z);
const mul=(a,s)=>V(a.x*s,a.y*s,a.z*s);
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a,b)=>V(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
const len=a=>Math.hypot(a.x,a.y,a.z);
const unit=a=>mul(a,1/Math.max(1e-8,len(a)));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const good=p=>p&&Number.isFinite(p.x+p.y+p.z);
function rotate(v,a,b){
 const c=clamp(dot(a,b),-1,1),axis=cross(a,b);
 if(c<-.9999){const n=unit(cross(a,Math.abs(a.x)<.8?V(1,0,0):V(0,1,0)));return sub(mul(n,2*dot(n,v)),v);}
 const x=cross(axis,v);return add(add(v,x),mul(cross(axis,x),1/(1+c)));
}
export function measuredArmTriangle(image,world,aspect=4/3){
 const valid=pts=>pts?.length===3&&pts.every(p=>good(p)&&Math.min(p.visibility??1,p.presence??1)>=.38);
 const transform=(pts,metric)=>pts.map(p=>V(-p.x*(metric?1:aspect),-p.y,p.z*(metric?1:aspect)));
 const im=valid(image)?transform(image,false):null, w=valid(world)?transform(world,true):null;
 const plausible=pts=>pts&&len(sub(pts[1],pts[0]))>.015&&len(sub(pts[2],pts[1]))>.015;
 return plausible(w)?w:plausible(im)?im:null;
}
export function retargetElbow(source,shoulder,wrist){
 if(!source?.every(good)||!good(shoulder)||!good(wrist))return null;
 const [s,e,w]=source,a=sub(e,s),b=sub(w,e),chord=sub(w,s),d=len(chord),av=len(a),bv=len(b);
 if(av<.001||bv<.001)return null;
 const target=sub(wrist,shoulder),span=len(target),t=unit(target);
 if(span<.001)return add(shoulder,mul(unit(a),.20));
 if(d<.001)return add(add(shoulder,mul(target,.5)),mul(unit(a),.30));
 const axis=unit(chord),along=dot(a,axis)/d,perp=sub(a,mul(axis,d*along));
 const straight=dot(unit(a),unit(b))>.965;
 // For almost extended arms, tiny tracking jitter must not produce a curved elbow.
 if(straight)return add(shoulder,mul(target,clamp(av/(av+bv),.25,.75)));
 const bend=rotate(perp,axis,t);
 const stretch=clamp(span/d,.25,5);
 const offset=mul(bend,Math.min(stretch,.72/Math.max(.001,len(bend))));
 return add(add(shoulder,mul(target,clamp(along,-.65,1.65))),offset);
}

// Convert measured bone directions to stable-length avatar segments.
// Unlike a screen-space target, a raised wrist may go outside the view.
export function armDirections(source,image){
 if(source?.length!==3||!source.every(good))return null;
 const a=sub(source[1],source[0]),b=sub(source[2],source[1]);
 if(len(a)<.001||len(b)<.001)return null;
 let upper=unit(a),lower=unit(b);
 // If camera-plane evidence is strongly straight and metric depth is
 // only mildly bent, do not let uncertain monocular depth invent a curve.
 const ia=image?.length===3?sub(image[1],image[0]):null,ib=image?.length===3?sub(image[2],image[1]):null;
 const flat=q=>V(q.x,q.y,0);
 const screenStraight=ia&&ib&&len(flat(ia))>.012&&len(flat(ib))>.012&&dot(unit(flat(ia)),unit(flat(ib)))>.985&&len(flat(ia))/len(flat(ib))>.53&&len(flat(ia))/len(flat(ib))<1.9;
 const chord=sub(source[2],source[0]),axis=unit(chord);
 // Forward extension foreshortens in 2D. Trust a strong, nearly extended
 // metric depth chord even if the projected elbow looks slightly bent.
 const forward=axis.z<-.65&&-chord.z/(len(a)+len(b))>.62&&len(chord)/(len(a)+len(b))>.82&&upper.z<-.25&&lower.z<-.25;
 const straight=forward||dot(upper,lower)>.94||screenStraight&&dot(upper,lower)>.22;
 if(forward)return {upper:axis,lower:{...axis},straight:true};
 if(straight&&screenStraight){const chord=unit(sub(source[2],source[0])),screen=unit(flat(add(ia,ib))),lateral=Math.hypot(chord.x,chord.y);upper=unit(V(screen.x*lateral,screen.y*lateral,chord.z));lower={...upper};}
 if(straight){upper=unit(add(upper,lower));lower={...upper};}
 return {upper,lower,straight};
}
export function articulatedArm(shoulder,dirs,upperLength=.58,lowerLength=.54){
 if(!good(shoulder)||!dirs||!good(dirs.upper)||!good(dirs.lower))return null;
 const elbow=add(shoulder,mul(unit(dirs.upper),upperLength));
 const wrist=add(elbow,mul(unit(dirs.lower),lowerLength));
 return {shoulder,elbow,wrist};
}

// Keep the shoulder fixed. If the real arm extends beyond the view, rotate
// its whole triangle around the shoulder rather than translating the body.
export function fitVisibleArm(rig,aspect=4/3,fov=90){
 if(!rig||![rig.shoulder,rig.elbow,rig.wrist].every(good))return rig;
 const slope=Math.tan(fov*Math.PI/360),hSlope=slope*Math.max(.35,aspect);
 const s=rig.shoulder,w=sub(rig.wrist,s),e=sub(rig.elbow,s);
 const fits=p=>p.z<-.22&&Math.abs(p.x)+.16<=-p.z*hSlope*.96&&Math.abs(p.y)+.16<=-p.z*slope*.96;
 if(fits(rig.wrist))return rig;
 // Prefer the smallest rotation toward a comfortable point ahead and below.
 const axis=unit(w),safe=unit(sub(V(clamp(s.x,-.25,.25),-.32,-1.8),s));
 if(len(w)<.001)return rig;
 let best=rig;
 for(let i=1;i<=32;i++){
  const f=i/32,blend=add(mul(axis,1-f),mul(safe,f));
  const target=len(blend)>.001?unit(blend):safe;
  const next={shoulder:s,elbow:add(s,rotate(e,axis,target)),wrist:add(s,rotate(w,axis,target))};
  best=next;if(fits(next.wrist))return next;
 }
 return best;
}

// The detailed hand wrist is authoritative. Solve the elbow using the
// observed upper arm's bend plane, maintaining both anatomical bone lengths.
export function wristDrivenArm(shoulder,target,dirs,upperLength=.58,lowerLength=.54){
 if(!good(shoulder)||!good(target))return null;
 let chord=sub(target,shoulder);
 if(len(chord)<.001)chord=V(0,-.1,-.01);
 const axis=unit(chord),max=upperLength+lowerLength;
 const d=dirs?.straight&&len(chord)>max*.63?max-.0001:clamp(len(chord),Math.abs(upperLength-lowerLength)+.005,max-.001);
 const wrist=add(shoulder,mul(axis,d)),a=(upperLength**2-lowerLength**2+d*d)/(2*d);
 let bend=dirs?.upper?sub(dirs.upper,mul(axis,dot(dirs.upper,axis))):V(0,0,0);
 if(len(bend)<.025){
  const hint=V(shoulder.x<0?-.25:.25,-1,.15);bend=sub(hint,mul(axis,dot(hint,axis)));
  if(len(bend)<.01)bend=cross(axis,V(0,0,1));
 }
 const elbow=add(add(shoulder,mul(axis,a)),mul(unit(bend),Math.sqrt(Math.max(0,upperLength**2-a*a))));
 return {shoulder,elbow,wrist};
}
