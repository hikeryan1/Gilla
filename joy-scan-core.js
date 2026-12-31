// A one-frame mailbox prevents queued camera frames from becoming stale
// movement after a device stalls, switches camera, or restarts calibration.
export function createScanMailbox(){return {epoch:0,serial:0,pending:null};}
export function resetScanMailbox(m){m.epoch++;m.pending=null;}
export function beginScan(m,stamp){
 if(m.pending)return null;
 return m.pending={epoch:m.epoch,id:++m.serial,stamp};
}
export function acceptScan(m,r,now,maxAge=175){
 if(!m.pending||r.epoch!==m.epoch||r.id!==m.pending.id)return false;
 const pending=m.pending;m.pending=null;
 return r.stamp===pending.stamp&&now-pending.stamp<=maxAge&&now>=pending.stamp;
}
export function scanTimedOut(m,now,limit=175){return !!m.pending&&now-m.pending.stamp>limit;}
