import {createJoyRoom} from './joy-room.js?v=60';
import {readGamepads} from './controller-test-core.js';
import {CONTROLS,readPadControls,learnBinding} from './joy-pad-core.js?v=5';
const $=id=>document.getElementById(id),storeKey='gilla-pad-v2';
const split=document.body.dataset.world==='backrooms';
const activeControls=CONTROLS.filter(c=>split?!['grabLeft','grabRight'].includes(c.name):!['jump','restart'].includes(c.name)).map(c=>split&&c.name==='push'?{...c,label:'ZL · Left push'}:split&&c.name==='prepare'?{...c,label:'ZR · Right push'}:c);
let saved={};
try{const current=localStorage.getItem(storeKey),item=JSON.parse(current||localStorage.getItem('gilla-pad-v1')||'{}');if(item&&typeof item==='object'&&!Array.isArray(item))saved=item;if(!current)delete saved.grabRight;delete saved.selectLeft;delete saved.selectRight;localStorage.setItem(storeKey,JSON.stringify(saved));}catch{}
const save=()=>{try{localStorage.setItem(storeKey,JSON.stringify(saved));}catch{}};
const poll=()=>{try{return readGamepads(navigator.getGamepads?.()||[]);}catch{return []}};
let devices=poll(),previous=devices,baseline=devices,mapping=null,queue=[],waitUntil=0,waitingNeutral=false,lastUI=-1000,frame=0,room=null;
const empty=()=>({left:false,right:false,available:{left:false,right:false}});
const neutral=()=>({x:0,y:0,available:false});
const rows={};
for(const c of activeControls){
 const row=document.createElement('div');row.className='pad-binding';
 const label=document.createElement('span'),name=document.createElement('strong'),status=document.createElement('small'),button=document.createElement('button');
 name.textContent=c.label;status.textContent='Waiting';label.append(name,status);button.textContent=c.name==='grabRight'?'Map X':c.name==='jump'?'Map B':c.name==='restart'?'Map A':'Map';button.className='secondary';button.type='button';button.onclick=()=>begin([c]);row.append(label,button);$('pad-bindings').append(row);rows[c.name]={row,status,button};
}
const message=t=>{$('pad-message').textContent=t};
function begin(list){
 devices=poll();if(!devices.length){message('No controller detected. Pair the Joy-Cons, press a button, then try again.');return;}
 queue=[...list];advance();
}
function advance(){
 mapping=queue.shift()??null;baseline=poll();previous=baseline;waitingNeutral=!!mapping;waitUntil=performance.now()+250;
 $('pad-cancel').hidden=!mapping;
 if(mapping)message('Release buttons and center the sticks. Next: '+mapping.label+'.');
 else message('Mapping finished. Close settings and play.');
}
$('pad-map-all').onclick=()=>{if(!poll().length){message('Connect both controllers and press a button first.');return;}saved={};save();begin(activeControls);};
$('pad-cancel').onclick=()=>{queue=[];mapping=null;waitingNeutral=false;$('pad-cancel').hidden=true;message('Mapping stopped. Completed inputs are saved.');};
$('pad-clear').onclick=()=>{queue=[];mapping=null;waitingNeutral=false;saved={};save();$('pad-cancel').hidden=true;message('Custom mappings cleared. Recognized controllers are detected automatically.');};
function refresh(pad){
 $('pad-status').textContent=devices.length?devices.length+' gamepad'+(devices.length===1?'':'s')+' detected':'No controller detected';
 const count=activeControls.filter(c=>pad.available[c.name]).length;
 $('pad-ready').textContent=count===activeControls.length?'All controls ready':count+' / '+activeControls.length+' controls ready · map missing inputs if needed';
 for(const c of activeControls){const {status,row,button}=rows[c.name],b=pad.bindings[c.name],value=pad.values[c.name];
  status.textContent=b?(c.kind==='axis'?'Axis '+b.index+' · '+value.toFixed(2):'Button '+b.index+(value?' · pressed':'')):'Not mapped';
  row.dataset.active=String(c.kind==='axis'?Math.abs(value)>.16:!!value);button.textContent=mapping?.name===c.name?'Mapping…':c.name==='grabRight'?'Map X':c.name==='jump'?'Map B':c.name==='restart'?'Map A':'Map';button.disabled=!!mapping;
 }
 $('pad-map-all').disabled=!!mapping;$('pad-clear').disabled=!!mapping;
}
function tick(t){
 devices=poll();
 if(mapping){
  if(!devices.length){waitingNeutral=true;message('Controller disconnected. Reconnect, center sticks, and continue.');}
  else if(waitingNeutral){
   if(t>=waitUntil&&devices.every(d=>d.buttons.every(b=>!b.pressed&&b.value<.65))){
    baseline=devices;previous=devices;waitingNeutral=false;message((mapping.kind==='axis'?'Move only ': 'Press only ')+mapping.label+'.');
   }
  }else{
   const b=learnBinding(mapping,baseline,previous,devices,saved);
   if(b){saved[mapping.name]=b;save();advance();}
  }
 }
 const pad=readPadControls(devices,saved);
 const controls=mapping?{trigger:empty(),shoulders:empty(),grabButtons:empty(),jumpButton:{pressed:false,available:false},restartButton:{pressed:false,available:false},sticks:{left:neutral(),right:neutral()}}:pad;
 if(room)room.update({at:t,devices,trigger:controls.trigger,shoulders:controls.shoulders,grabButtons:controls.grabButtons,jumpButton:controls.jumpButton,restartButton:controls.restartButton,sticks:controls.sticks,inputPaused:!!mapping,cameraOn:false,horizontalFlip:false,samples:[],tracks:{},neutral:{}});
 if(t-lastUI>=100){refresh(pad);lastUI=t;}
 previous=devices;frame=requestAnimationFrame(tick);
}
frame=requestAnimationFrame(tick);
createJoyRoom().then(value=>{room=value;}).catch(error=>{console.error(error);});
window.addEventListener('pagehide',()=>cancelAnimationFrame(frame));window.addEventListener('pageshow',e=>{if(e.persisted)frame=requestAnimationFrame(tick);});
