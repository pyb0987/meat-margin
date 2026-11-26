import test from 'node:test';
import assert from 'node:assert/strict';
import {installInputVisibility} from '../dist/input-visibility.mjs';

function setup({top=440,bottom=486,offset=0,height=300,width=390,viewport=true}={}){
 const events={},frames=[],scrolls=[];
 const input={matches:s=>s==='#product-form input',getBoundingClientRect:()=>({top,bottom})};
 const doc={activeElement:input,addEventListener:(n,f)=>events['doc:'+n]=f};
 const win={innerWidth:width,innerHeight:300,requestAnimationFrame:f=>frames.push(f),scrollBy:x=>scrolls.push(x),addEventListener:(n,f)=>events['window:'+n]=f};
 if(viewport)win.visualViewport={offsetTop:offset,height,addEventListener:(n,f)=>events['visual:'+n]=f};
 installInputVisibility(win,doc);
 return {events,doc,win,scrolls,flush:()=>{while(frames.length)frames.shift()();}};
}
test('visual viewport shrink reveals clipped field without relying on window resize',()=>{
 const h=setup();h.events['visual:resize']();h.flush();
 assert.deepEqual(h.scrolls,[{top:313,behavior:'instant'}]);
});
test('panned viewport uses its actual visible offset',()=>{
 const h=setup({top:80,bottom:126,offset:160,height:300});h.events['doc:focusin']();h.flush();
 assert.equal(h.scrolls[0].top,-207);
});
test('visible fields and non-editor focus do not jump; queued focus uses latest element',()=>{
 const h=setup({top:100,bottom:146});h.events['doc:focusin']();h.flush();assert.equal(h.scrolls.length,0);
 h.events['visual:resize']();h.doc.activeElement={matches:()=>false};h.flush();assert.equal(h.scrolls.length,0);
});
test('resize events coalesce and browsers without visual viewport still work',()=>{
 const h=setup({viewport:false});h.events['doc:focusin']();h.events['window:resize']();h.flush();
 assert.equal(h.scrolls.length,1);assert.equal(h.scrolls[0].top,313);
 const desktop=setup({width:1000});desktop.events['doc:focusin']();desktop.flush();assert.equal(desktop.scrolls.length,0);
});
