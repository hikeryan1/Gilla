import {PROTOCOL,roomId,normalizeCode,roomCode} from './pair-core.js?v=0.6.1';
let library;
function loadPeer(){
 if(window.Peer)return Promise.resolve(window.Peer);
 if(!library)library=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
  const timer=setTimeout(()=>fail('Connection library timed out.'),18000);
  function fail(message){clearTimeout(timer);s.remove();reject(Error(message));}
  s.onerror=()=>fail('Connection library could not load.');
  s.onload=()=>{clearTimeout(timer);window.Peer?resolve(window.Peer):fail('Connection library unavailable.');};
  document.head.append(s);
 }).catch(e=>{library=null;throw e;});
 return library;
}
export function openLink({host=false,code=host?roomCode():'',onState=()=>{},onData=()=>{}}={}){
 code=normalizeCode(code);const id=roomId(code);let peer=null,conn=null,closed=false,connected=false,opened=false,timeout=null;
 const notify=(state,message)=>{if(!closed)onState(state,message);};
 const clear=()=>{clearTimeout(timeout);timeout=null;};
 function fail(message){if(closed)return;clear();connected=false;notify('error',message);close();}
 function close(){if(closed)return;closed=true;clear();connected=false;try{conn?.close();}catch{}try{peer?.destroy();}catch{}conn=null;peer=null;}
 function attach(c){
  conn=c;clear();timeout=setTimeout(()=>fail('Device connection timed out. Check both devices are online and try a new code.'),25000);
  c.on('open',()=>{
   if(closed||conn!==c)return;
   clear();opened=true;
   timeout=setTimeout(()=>fail('Pairing approval timed out. Generate a new code.'),45000);
   if(host)notify('approval','Phone requests connection. Approve only your own phone.');
   else notify('approval','Waiting for approval on the iPad…');
  });
  c.on('data',m=>{
   if(closed||conn!==c||!opened)return;
   if(!host&&!connected&&m?.v===PROTOCOL&&m.t==='approved'){clear();connected=true;notify('connected','iPad connected');return;}
   if(connected)onData(m);
  });
  c.on('close',()=>{if(!closed&&conn===c)fail('Other device disconnected. Pair again.');});
  c.on('error',e=>{if(!closed&&conn===c)fail(e.message||'Device connection failed.');});
 }
 async function start(){
  notify('connecting','Opening connection…');
  timeout=setTimeout(()=>fail('Connection service timed out. Check internet access and retry.'),30000);
  try{
   const Peer=await loadPeer();if(closed)return;
   peer=host?new Peer(id,{debug:0}):new Peer({debug:0});
   peer.on('error',e=>fail(e.type==='peer-unavailable'?'Room not found. Open the iPad pairing screen and check the code.':e.message||'Connection service unavailable.'));
   peer.on('disconnected',()=>{if(!closed&&!connected)fail('Connection service disconnected. Try again.');});
   if(host)peer.on('connection',c=>{
    if(closed||conn||c.metadata?.v!==PROTOCOL||c.metadata?.code!==code){c.close();return;}
    attach(c);
   });
   peer.on('open',()=>{
    if(closed)return;clear();
    if(host){notify('waiting','Ready. Enter this code on the iPhone.');timeout=setTimeout(()=>fail('Code expired. Generate a new code.'),180000);}
    else attach(peer.connect(id,{reliable:true,serialization:'json',metadata:{v:PROTOCOL,code}}));
   });
  }catch(e){fail(e.message||'Unable to connect.');}
 }
 return {code,start,close,approve(){if(!host||closed||!opened||connected||!conn?.open)return false;try{conn.send({v:PROTOCOL,t:'approved'});clear();connected=true;notify('connected','Phone connected');return true;}catch{fail('Approval failed. Pair again.');return false;}},get connected(){return connected;},send(m){if(!connected||!conn?.open)return false;try{if(['hand','pose'].includes(m?.t)&&(conn.dataChannel?.bufferedAmount||0)>12000)return false;conn.send(m);return true;}catch{return false;}}};
}
