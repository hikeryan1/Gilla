// Local-only image processing worker; no camera frames leave the browser.
import {createColorScanner,rejectEdgeComponents} from './joy-identity-core.js?v=2';
let scan=null,epoch=-1,w=0,h=0;
self.onmessage=e=>{
 const {id,epoch:next,stamp,width,height,rgba,rect}=e.data;
 if(!scan||epoch!==next||w!==width||h!==height){epoch=next;w=width;h=height;scan=createColorScanner(w,h);}
 const candidates=rejectEdgeComponents(scan(new Uint8ClampedArray(rgba)),rect);
 self.postMessage({id,epoch,stamp,rect,candidates});
};
