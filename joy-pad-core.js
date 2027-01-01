// Camera-free controller bindings. Unknown raw layouts are explicitly learned,
// not guessed. Paired known layouts use the browser's standard button order.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const SIDES=['left','right'];
const button=(name,side,index,label)=>({name,side,kind:'button',index,label});
const axis=(name,side,index,direction,label)=>({name,side,kind:'axis',index,direction,label});
export const CONTROLS=[
 button('push','left',6,'ZL · Push'),button('prepare','right',7,'ZR · Prepare'),
 button('climbLeft','left',4,'L · Climb'),button('climbRight','right',5,'R · Climb'),
 button('grabLeft','left',12,'↑ · Toggle grip'),button('grabRight','right',3,'X · Toggle grip'),
 button('jump','right',0,'B · Jump'),button('restart','right',1,'A · Play again'),
 axis('leftX','left',0,1,'Left stick →'),axis('leftY','left',1,-1,'Left stick ↑'),
 axis('rightX','right',2,1,'Right stick →'),axis('rightY','right',3,-1,'Right stick ↑')
];
const down=b=>!!b?.pressed||b?.value>=.65;
const applePair=d=>/joy-con\s*\(l\/r\).*extended gamepad/i.test(d.id);
const paired=d=>applePair(d)||d.mapping==='standard'&&d.axes.length>=4&&!/joy-con\s*\([lr]\)/i.test(d.id);
const individual=(d,side)=>new RegExp('joy-con\\s*\\('+(side==='left'?'l':'r')+'\\)','i').test(d.id);
const has=(d,b)=>b.kind==='axis'?Number.isFinite(d?.axes?.[b.index]):!!d?.buttons?.[b.index];
export function matchingDevice(devices,b){
 if(!b||!Number.isInteger(b.index))return null;
 const matches=devices.filter(d=>d.id===b.id&&has(d,b));
 return matches.find(d=>d.key===b.key)??(matches.length===1?matches[0]:null);
}
export function defaultBindings(devices,saved={}){
 const out={};
 for(const c of CONTROLS){
  if(matchingDevice(devices,saved[c.name])&&saved[c.name].kind===c.kind){out[c.name]=saved[c.name];continue;}
  // Player reported that the paired iPad mapping put Y on slot 3.
  // Explicit physical X mapping still takes precedence.
  const candidate=d=>applePair(d)&&c.name==='grabRight'?{...c,index:2}:applePair(d)&&c.name==='jump'?{...c,index:1}:applePair(d)&&c.name==='restart'?{...c,index:0}:c;
  const d=devices.find(x=>paired(x)&&has(x,candidate(x)))??devices.find(x=>x.mapping==='standard'&&individual(x,c.side)&&has(x,candidate(x)));
  if(d){const b=candidate(d);out[c.name]={kind:c.kind,index:b.index,id:d.id,key:d.key,sign:c.direction??1,center:0};}
 }
 return out;
}
export function axisValue(raw,b){
 const center=clamp(Number(b.center)||0,-.8,.8),d=raw-center;
 const normalized=d/(d>=0?1-center:1+center);
 return clamp(normalized*(b.sign===-1?-1:1),-1,1);
}
export function sameBinding(a,b){return !!a&&!!b&&a.kind===b.kind&&a.id===b.id&&a.index===b.index&&(!a.key||!b.key||a.key===b.key);}
export function readPadControls(devices,saved={}){
 const bindings=defaultBindings(devices,saved),values={},available={};
 for(const c of CONTROLS){
  const b=bindings[c.name],d=matchingDevice(devices,b);available[c.name]=!!d;
  values[c.name]=!d?0:c.kind==='button'?Number(down(d.buttons[b.index])):axisValue(d.axes[b.index],b);
 }
 const pair=(left,right)=>({left:!!values[left],right:!!values[right],available:{left:available[left],right:available[right]}});
 const stick=side=>({x:values[side+'X'],y:values[side+'Y'],available:available[side+'X']&&available[side+'Y']});
 return {bindings,values,available,trigger:pair('push','prepare'),shoulders:pair('climbLeft','climbRight'),grabButtons:pair('grabLeft','grabRight'),jumpButton:{pressed:!!values.jump,available:available.jump},restartButton:{pressed:!!values.restart,available:available.restart},sticks:{left:stick('left'),right:stick('right')}};
}
// Learn only a deliberately moved axis, ignoring axes already used by
// another logical input. The sign and center are calibrated from this move.
export function learnBinding(control,baseline,previous,current,known={}){
 if(!control)return null;
 const prefer=current.some(d=>individual(d,control.side));
 const eligible=d=>!prefer||individual(d,control.side);
 const allowed=b=>!Object.entries(known).some(([name,v])=>name!==control.name&&sameBinding(v,b));
 const candidates=[];
 for(const d of current){
  if(!eligible(d))continue;
  const prior=previous.find(p=>p.key===d.key),start=baseline.find(p=>p.key===d.key);
  if(!prior||!start)continue;
  if(control.kind==='button'){
   for(let i=0;i<d.buttons.length;i++)if(down(d.buttons[i])&&!down(prior.buttons[i])){
    const b={kind:'button',index:i,id:d.id,key:d.key};if(allowed(b))candidates.push({b,score:1});
   }
  }else for(let i=0;i<d.axes.length;i++){
   const center=start.axes[i],value=d.axes[i],change=value-center;
   // A centered thumbstick produces a strong change in the requested
   // direction. Returning the previous mapped axis cannot be mistaken.
   if(!Number.isFinite(center)||Math.abs(center)>.22||Math.abs(change)<.58)continue;
   const b={kind:'axis',index:i,id:d.id,key:d.key,sign:change>0?1:-1,center};if(allowed(b))candidates.push({b,score:Math.abs(change)});
  }
 }
 candidates.sort((a,b)=>b.score-a.score);
 if(!candidates.length||candidates.length>1&&candidates[0].score-candidates[1].score<.16)return null;
 return candidates[0].b;
}
export function stickVector(stick,deadzone=.15){
 if(!stick?.available)return {x:0,y:0,magnitude:0};
 const x=clamp(Number(stick.x)||0,-1,1),y=clamp(Number(stick.y)||0,-1,1),n=Math.hypot(x,y);
 if(n<=deadzone)return {x:0,y:0,magnitude:0};
 const m=clamp((n-deadzone)/(1-deadzone),0,1);
 return {x:x/n*m,y:y/n*m,magnitude:m};
}

// Only a fresh, connected A press after capture can restart the game.
export function createRestartLatch(){return {ready:false,previous:false};}
export function stepRestartLatch(state,input,{caught=false,paused=false}={}){
 const ready=!!input?.available&&!paused,pressed=ready&&!!input?.pressed;
 const edge=ready&&state.ready&&pressed&&!state.previous;
 state.ready=ready;state.previous=pressed;
 return caught&&edge;
}
