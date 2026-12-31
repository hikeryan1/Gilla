import {readGamepads,inputChanges,identify,checkPair,updateActivity,formatReport} from './controller-test-core.js?v=1';
const $=id=>document.getElementById(id);
const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const els={start:$('start'),reset:$('reset'),status:$('status'),lamp:$('statusLamp'),count:$('count'),hint:$('hint'),left:$('bindLeft'),right:$('bindRight'),leftResult:$('leftResult'),rightResult:$('rightResult'),pair:$('pairResult'),capture:$('captureMessage'),list:$('deviceList'),log:$('log'),clear:$('clearLog'),copy:$('copy'),report:$('reportText'),copyStatus:$('copyStatus')};
let running=false,previous=[],current=[],assignments={},history={},log=[],capture=null,frameId=0,lastPaint=-Infinity,lastStatus='',lastDeviceKeys='',errorMessage='';
const cards=new Map();
function addLog(message){
 const seconds=new Date().toLocaleTimeString(undefined,{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
 log.unshift(seconds+'  '+message);log=log.slice(0,35);
}
function updateStatus(){
 const count=current.length,key=running+'|'+count+'|'+errorMessage;
 if(key===lastStatus)return;lastStatus=key;
 els.count.textContent=String(count);els.lamp.dataset.live=String(count>0);
 els.status.textContent=errorMessage?'Gamepad input unavailable':!running?'Not started':count?'Controller input ready':'Waiting for controllers';
 els.hint.textContent=errorMessage||(!running?'Controllers appear after a button press. No camera or microphone is needed.':count===0?'Press a button on each Bluetooth-paired controller. The browser may not expose a controller before interaction.':count===1?'One browser device detected. It may represent one Joy-Con or a combined pair.':'Multiple browser devices detected. Identify the left and right triggers below.');
 els.left.disabled=els.right.disabled=!current.length;els.copy.disabled=!running;els.clear.disabled=!running;
}
function capturePrompt(message){els.capture.hidden=!message;els.capture.textContent=message||'';}
function armCapture(side){
 if(!running||!current.length)return;
 capture={side,deadline:performance.now()+20000};
 capturePrompt('Waiting for '+(side==='left'?'left ZL':'right ZR')+'… Press only that trigger now.');
 els.left.textContent=side==='left'?'Press ZL now':'Test ZL';
 els.right.textContent=side==='right'?'Press ZR now':'Test ZR';
}
function finishCapture(message){
 capture=null;els.left.textContent='Test ZL';els.right.textContent='Test ZR';capturePrompt(message);
}
function paintMapping(){
 for(const side of ['left','right']){
  const a=assignments[side],node=side==='left'?els.leftResult:els.rightResult;
  node.textContent=a?'Device '+a.index+' · Button '+a.button+(current.some(g=>g.key===a.key)?'':' · disconnected'):(side==='left'?'ZL':'ZR')+' not tested';
 }
 const pair=checkPair(assignments,current);els.pair.textContent=pair.text;els.pair.dataset.kind=pair.kind;
}
function newDevice(g){
 const el=make('article','device');
 const head=make('header'),ident=make('div'),label=make('h3','',g.id),details=make('small','','Device '+g.index+' · '+(g.mapping||'raw mapping')+' · '+g.buttons.length+' buttons · '+g.axes.length+' axes');
 ident.append(label,details);head.append(ident,make('span','online','Connected'));el.append(head);
 el.append(make('h4','','Buttons'));
 const grid=make('div','buttons'),buttons=g.buttons.map((_,i)=>{const item=make('div','game-button');const value=make('b','','0.00');item.append(make('span','','B'+i),value);grid.append(item);return {item,value};});el.append(grid);
 el.append(make('h4','','Axes'));
 const axes=g.axes.map((_,i)=>{
  const row=make('div','axis'),track=make('div','axis-track'),fill=make('i','axis-fill'),value=make('span','axis-value','0.00');
  track.append(fill);row.append(make('span','','A'+i),track,value);el.append(row);return {row,fill,value};
 });
 if(!axes.length)el.append(make('p','','No analog axes reported.'));
 const pairs=make('div','axis-pairs'),dots=[];
 for(let i=0;i+1<axes.length;i+=2){const item=make('div','axis-pair'),square=make('div','axis-square'),dot=make('i','axis-dot');square.append(dot);item.append(square,make('span','','A'+i+' / A'+(i+1)));pairs.append(item);dots.push({dot,i});}
 if(dots.length)el.append(pairs);
 return {el,buttons,axes,dots};
}
function paintDevices(){
 const keys=current.map(g=>g.key+'|'+g.buttons.length+'|'+g.axes.length).join(';');
 if(keys!==lastDeviceKeys||(!current.length&&els.list.children.length===0)){
  lastDeviceKeys=keys;els.list.replaceChildren();const incoming=new Map();
  for(const g of current){let card=cards.get(g.key);if(!card||card.buttons.length!==g.buttons.length||card.axes.length!==g.axes.length)card=newDevice(g);incoming.set(g.key,card);els.list.append(card.el);}
  cards.clear();for(const [key,card] of incoming)cards.set(key,card);
  if(!current.length)els.list.append(make('div','empty','No controllers detected yet.'));
 }
 for(const g of current){
  const c=cards.get(g.key);if(!c)continue;
  g.buttons.forEach((b,i)=>{const v=c.buttons[i];v.item.classList.toggle('on',b.pressed||b.value>=.65);v.value.textContent=b.value.toFixed(2);});
  g.axes.forEach((a,i)=>{const v=c.axes[i];v.fill.style.left=(a<0?50+a*50:50)+'%';v.fill.style.width=Math.abs(a)*50+'%';v.value.textContent=(a>=0?'+':'')+a.toFixed(2);});
  for(const {dot,i} of c.dots){dot.style.left=(50+g.axes[i]*42)+'%';dot.style.top=(50+g.axes[i+1]*42)+'%';}
 }
}
function paint(){
 updateStatus();paintMapping();paintDevices();els.log.textContent=log.length?log.join('\n'):'No inputs recorded.';
}
function poll(now){
 if(!running)return;
 if(document.hidden){previous=[];frameId=requestAnimationFrame(poll);return;}
 try{
  current=readGamepads(navigator.getGamepads());
  errorMessage='';
 }catch(e){current=[];errorMessage='Cannot read gamepads: '+(e.message||e.name||'browser permission or support issue');}
 const before=new Map(previous.map(g=>[g.key,g])),after=new Map(current.map(g=>[g.key,g]));
 for(const g of current)if(!before.has(g.key))addLog('Device '+g.index+' connected: '+g.id);
 for(const g of previous)if(!after.has(g.key))addLog('Device '+g.index+' disconnected');
 const {presses,axisChanges}=inputChanges(previous,current);
 for(const e of presses)addLog('Device '+e.index+' pressed B'+e.button+' ('+e.value.toFixed(2)+')');
 for(const e of axisChanges)addLog('Device '+e.index+' moved A'+e.axis+' = '+e.value.toFixed(2));
 if(capture){
  if(now>capture.deadline)finishCapture('Test timed out. Tap the test button to retry.');
  else if(presses.length===1){
   const side=capture.side,e=presses[0];assignments=identify(assignments,side,e);finishCapture((side==='left'?'ZL':'ZR')+' recorded on device '+e.index+', button '+e.button+'.');
  }else if(presses.length>1)capturePrompt('Multiple buttons detected. Release them, then press only the requested trigger.');
 }
 history=updateActivity(history,current);previous=current;
 if(now-lastPaint>=65){paint();lastPaint=now;}
 frameId=requestAnimationFrame(poll);
}
els.start.onclick=()=>{
 if(running)return;
 if(typeof navigator.getGamepads!=='function'){errorMessage='This browser does not expose the Gamepad API. Try Safari on the iPhone or iPad.';updateStatus();return;}
 running=true;previous=[];els.start.disabled=true;els.start.textContent='Test running';els.reset.disabled=false;els.clear.disabled=false;els.copy.disabled=false;
 addLog('Test started');paint();frameId=requestAnimationFrame(poll);
};
els.left.onclick=()=>armCapture('left');els.right.onclick=()=>armCapture('right');
els.reset.onclick=()=>{assignments={};history={};log=[];previous=current;finishCapture('Test reset.');addLog('Test reset');paint();};
els.clear.onclick=()=>{log=[];paint();};
els.copy.onclick=async()=>{
 const report=formatReport(current,assignments,history);
 els.report.hidden=false;els.report.value=report;els.copyStatus.hidden=false;
 try{await navigator.clipboard.writeText(report);els.copyStatus.textContent='Report copied.';}
 catch{els.report.focus();els.report.select();els.copyStatus.textContent='Select and copy the report above.';}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){previous=[];if(capture)finishCapture('Test paused. Retry the trigger when you return.');}});
window.addEventListener('pagehide',()=>{cancelAnimationFrame(frameId);running=false;});
paint();
