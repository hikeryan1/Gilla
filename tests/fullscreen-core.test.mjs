import test from 'node:test';
import assert from 'node:assert/strict';
import {attachGameFullscreen} from '../fullscreen-core.js';
function fake(mode){
 const classes=new Set(), events={}, winEvents={};
 const doc={body:{classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k)}},fullscreenElement:null,addEventListener:(n,f)=>events[n]=f};
 const win={addEventListener:(n,f)=>winEvents[n]=f,requestAnimationFrame:f=>f()};
 const button={textContent:'',attrs:{},setAttribute(k,v){this.attrs[k]=v},addEventListener(n,f){this[n]=f}},panel={};
 if(mode==='native'){panel.requestFullscreen=async()=>{doc.fullscreenElement=panel;events.fullscreenchange()};doc.exitFullscreen=async()=>{doc.fullscreenElement=null;events.fullscreenchange()};}
 if(mode==='reject')panel.requestFullscreen=async()=>{throw Error('not available')};
 const c=attachGameFullscreen({doc,win,panel,button});
 return {doc,events,classes,winEvents,button,c,panel};
}
test('native fullscreen enters and exits',async()=>{const {c,classes,doc,panel,button}=fake('native');await c.toggle();assert.equal(doc.fullscreenElement,panel);assert.ok(classes.has('play-view'));assert.equal(button.textContent,'Exit full screen');await c.toggle();assert.ok(!classes.has('play-view'));assert.equal(doc.fullscreenElement,null);});
test('unsupported or rejected request keeps usable viewport fallback',async()=>{for(const m of ['unsupported','reject']){const {c,classes,button}=fake(m);await c.toggle();assert.ok(classes.has('play-view'));assert.equal(button.attrs['aria-pressed'],'true');await c.exit();assert.equal(button.textContent,'Full screen');assert.ok(!classes.has('play-view'));}});
test('browser-native external exit restores normal layout',async()=>{const {c,doc,events,classes}=fake('native');await c.toggle();doc.fullscreenElement=null;events.fullscreenchange();assert.equal(c.isActive(),false);assert.ok(!classes.has('play-view'));});
test('Escape exits the fallback',async()=>{const {c,winEvents,classes}=fake('unsupported');await c.toggle();winEvents.keydown({key:'Escape',preventDefault(){}});assert.ok(!classes.has('play-view'));});
