import test from 'node:test';
import assert from 'node:assert/strict';
import {createScanMailbox,resetScanMailbox,beginScan,acceptScan,scanTimedOut} from '../joy-scan-core.js';
test('only one camera frame can be in flight; additional frames cannot queue',()=>{
 const m=createScanMailbox(),a=beginScan(m,100);assert.ok(a);assert.equal(beginScan(m,110),null);
 assert.equal(acceptScan(m,a,125),true);assert.ok(beginScan(m,135));
});
test('late frame results are discarded and do not lock out the next capture',()=>{
 const m=createScanMailbox(),a=beginScan(m,100);assert.equal(scanTimedOut(m,281),true);assert.equal(acceptScan(m,a,281),false);assert.ok(beginScan(m,290));
});
test('camera reset invalidates an old response without clearing the current request',()=>{
 const m=createScanMailbox(),a=beginScan(m,100);resetScanMailbox(m);const b=beginScan(m,120);
 assert.equal(acceptScan(m,a,130),false);assert.equal(m.pending.id,b.id);assert.equal(acceptScan(m,b,140),true);
});
