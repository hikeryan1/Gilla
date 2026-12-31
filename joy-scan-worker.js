// Local-only image processing worker; no camera frames leave the browser.
import {createColorScanner,markEdgeComponents} from './joy-identity-core.js?v=5';
import {createAprilScanner} from './joy-apriltag-core.js?v=2';
let scan=null,epoch=-1,w=0,h=0,mode='color';
self.onmessage=e=>{
 const {id,epoch:next,stamp,width,height,rgba,rect,mode:nextMode='color'}=e.data;
 if(!scan||epoch!==next||w!==width||h!==height||mode!==nextMode){epoch=next;w=width;h=height;mode=nextMode;scan=mode==='tag'?createAprilScanner(w,h):createColorScanner(w,h);}
 const pixels=new Uint8ClampedArray(rgba),candidates=mode==='tag'?scan(pixels,rect):markEdgeComponents(scan(pixels),rect);
 self.postMessage({id,epoch,stamp,rect,candidates});
};
