import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {openLink} from '../pair-link.js';
import {PROTOCOL} from '../pair-core.js';
class FakeConnection extends EventEmitter {
 constructor(code){super();this.metadata={v:PROTOCOL,code};this.open=true;this.sent=[];this.dataChannel={bufferedAmount:0};}
 send(m){this.sent.push(m);}
 close(){this.open=false;}
}
let peer;
class FakePeer extends EventEmitter {
 constructor(){super();peer=this;}
 connect(){this.conn=new FakeConnection('ABC234');return this.conn;}
 destroy(){}
}
test('host receives no motion before approval; approved phone can send',async()=>{
 globalThis.window={Peer:FakePeer};
 const states=[],data=[],room=openLink({host:true,code:'ABC234',onState:s=>states.push(s),onData:m=>data.push(m)});
 try{
  await room.start();peer.emit('open');const c=new FakeConnection('ABC234');peer.emit('connection',c);c.emit('open');
  assert.equal(states.at(-1),'approval');assert.equal(room.connected,false);c.emit('data',{t:'pose'});assert.equal(data.length,0);
  assert.equal(room.approve(),true);assert.equal(c.sent[0].t,'approved');assert.equal(room.connected,true);c.emit('data',{t:'pose'});assert.equal(data.length,1);
 }finally{room.close();delete globalThis.window;}
});
test('phone cannot send data or enable connected state before explicit approval',async()=>{
 globalThis.window={Peer:FakePeer};
 const states=[],room=openLink({code:'ABC234',onState:s=>states.push(s)});
 try{
  await room.start();peer.emit('open');const c=peer.conn;c.emit('open');assert.equal(room.connected,false);assert.equal(room.send({t:'pose'}),false);
  c.emit('data',{v:PROTOCOL,t:'approved'});assert.equal(room.connected,true);assert.equal(states.at(-1),'connected');
 }finally{room.close();delete globalThis.window;}
});
