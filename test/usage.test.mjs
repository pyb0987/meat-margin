import test from 'node:test';
import assert from 'node:assert/strict';
import {createUsage,savedChangeFlags,configured,posthogTransport,CONSENT_KEY,ID_KEY} from '../dist/usage.mjs';
const product={id:'private-id',name:'Confidential',cost:19000,price:3000,loss:10,quantity:7};
function harness({enabled=true,consent=false,send}={}){
 let time=0,counter=0;const sent=[],data=new Map(consent?[[CONSENT_KEY,'yes']]:[]);
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const usage=createUsage({enabled,storage,send:send??(e=>sent.push(e)),now:()=>time,timestamp:()=>new Date(time).toISOString(),uuid:()=>`00000000-0000-4000-8000-${String(++counter).padStart(12,'0')}`});
 return {usage,sent,data,advance:ms=>time+=ms};
}
test('default off and unconfigured fail closed, opt-in persists only random identity',()=>{
 const h=harness();h.usage.track('editor_opened');h.advance(15000);h.usage.flush();assert.deepEqual(h.sent,[]);assert.equal(h.data.has(ID_KEY),false);
 h.usage.setConsent(true);assert.equal(h.sent[0].event,'meat_session_started');assert.equal(h.data.get(CONSENT_KEY),'yes');
 const disabled=harness({enabled:false,consent:true});disabled.usage.setConsent(true);disabled.usage.track('editor_opened');assert.deepEqual(disabled.sent,[]);
 assert.equal(configured({projectToken:'phc_test',region:'US',allowedOrigins:['https://pilot.test']},'http://localhost:4317'),false);
 assert.equal(configured({projectToken:'phx_secret',region:'US',allowedOrigins:['https://pilot.test']},'https://pilot.test'),false);
});
test('wire properties are allowlisted; unknown events and raw values never leave',()=>{
 const h=harness({consent:true});h.usage.track('product_saved',{...product,price_changed:true,name_changed:false,arbitrary:'secret',editor_active_seconds:9999});h.usage.track('secret-event',product);
 assert.equal(h.sent.length,2);const e=h.sent[1];assert.equal(e.properties.price_changed,true);assert.equal(e.properties.name_changed,false);
 for(const key of Object.keys(product))assert.equal(e.properties[key],undefined);
 assert.equal(e.properties.arbitrary,undefined);assert.equal(e.properties.editor_active_seconds,undefined);
 assert.equal(JSON.stringify(h.sent).includes('Confidential'),false);
});
test('saved flags compare final values only; derived margin differs from quantity/name',()=>{
 assert.deepEqual(savedChangeFlags(null,product),{});
 const unchanged=savedChangeFlags(product,{...product});assert.ok(Object.values(unchanged).every(x=>x===false));
 const changed=savedChangeFlags(product,{...product,price:3100});assert.equal(changed.price_changed,true);assert.equal(changed.calculated_margin_changed,true);assert.equal(changed.cost_changed,false);
 const quantity=savedChangeFlags(product,{...product,quantity:100});assert.equal(quantity.quantity_changed,true);assert.equal(quantity.calculated_margin_changed,false);
});
test('active time counts once, caps idle and excludes hidden time',()=>{
 const h=harness({consent:true});h.advance(15000);h.usage.flush();h.usage.flush();assert.equal(h.sent.filter(x=>x.event==='meat_usage_time').length,1);
 h.advance(105000);h.usage.flush();let time=h.sent.filter(x=>x.event==='meat_usage_time');assert.deepEqual(time.map(x=>x.properties.active_seconds),[15,45]);
 h.usage.setForeground(false);h.advance(120000);h.usage.flush();assert.equal(h.sent.filter(x=>x.event==='meat_usage_time').length,2);
 h.usage.setForeground(true);h.advance(10000);h.usage.flush();assert.equal(h.sent.at(-1).properties.active_seconds,10);
});
test('30-minute idle starts new session and editor time uses active intervals',()=>{
 const h=harness({consent:true});h.usage.track('editor_opened');h.advance(10000);h.usage.track('product_saved',{price_changed:true});assert.equal(h.sent.at(-1).properties.editor_active_seconds,10);
 h.advance(5000);h.usage.track('product_saved',{cost_changed:true});assert.equal(h.sent.at(-1).properties.editor_active_seconds,5);
 h.advance(1800000);h.usage.activity();assert.equal(h.sent.filter(x=>x.event==='meat_session_started').length,2);
});
test('revocation drops pending time and clears identity; other-tab revocation also stops sends',()=>{
 const h=harness({consent:true});h.advance(8000);const count=h.sent.length;h.usage.setConsent(false);h.usage.flush();h.usage.track('editor_opened');assert.equal(h.sent.length,count);assert.equal(h.data.has(ID_KEY),false);
 h.usage.setConsent(true);const next=h.sent.length;h.data.set(CONSENT_KEY,'no');h.usage.track('product_saved',{price_changed:true});h.usage.flush();assert.equal(h.sent.length,next);
});
test('transport and storage failures do not escape analytics',async()=>{
 const h=harness({consent:true,send:()=>{throw Error('offline');}});assert.doesNotThrow(()=>h.usage.track('editor_opened'));
 const reject=harness({consent:true,send:()=>Promise.reject(Error('offline'))});reject.usage.track('editor_opened');await Promise.resolve();
 const u=createUsage({enabled:true,storage:{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}},send(){throw Error('must not call');}});assert.equal(u.setConsent(true),false);
});
test('HTTP adapter omits credentials/referrer and uses only configured region/project token',async()=>{
 let request;const send=posthogTransport({projectToken:'phc_test',region:'EU'},async(...args)=>{request=args;return {ok:true};});await send({event:'meat_editor_opened',distinct_id:'random',properties:{}});
 assert.equal(request[0],'https://eu.i.posthog.com/i/v0/e/');assert.equal(request[1].credentials,'omit');assert.equal(request[1].referrerPolicy,'no-referrer');assert.equal(request[1].keepalive,true);assert.equal(JSON.parse(request[1].body).api_key,'phc_test');
});

test('last observed session span includes idle time without inventing active time',()=>{
 const h=harness({consent:true});h.advance(120000);h.usage.setForeground(false);
 assert.equal(h.sent.find(e=>e.event==='meat_usage_time').properties.active_seconds,60);
 assert.equal(h.sent.at(-1).event,'meat_session_observed');assert.equal(h.sent.at(-1).properties.session_elapsed_seconds,120);
 h.advance(500000);const n=h.sent.length;h.usage.setForeground(false);assert.equal(h.sent.length,n);
});

test('registered consent and lifecycle handlers enforce opt-in, focus and cross-tab revocation',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=(await readFile(new URL('../dist/usage-browser.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'').replace('export const usage=','const usage=');
 const nodes=new Map(),data=new Map(),docHandlers={},winHandlers={},requests=[];let clock=0,interval;
 const node=k=>{if(!nodes.has(k))nodes.set(k,{checked:false,disabled:false,showModal(){this.open=true;},close(){this.open=false;}});return nodes.get(k);};
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const document={visibilityState:'visible',hasFocus:()=>true,querySelector:node,addEventListener:(k,f)=>docHandlers[k]=f};
 const window={localStorage:storage,addEventListener:(k,f)=>winHandlers[k]=f};
 const config={projectToken:'phc_test',region:'US',allowedOrigins:['https://pilot.test']};
 const deps={usageConfig:config,configured,createUsage:opts=>createUsage({...opts,now:()=>clock}),posthogTransport,CONSENT_KEY,window,document,location:{origin:'https://pilot.test'},fetch:(...args)=>{requests.push(args);return Promise.resolve({ok:true});},setInterval:fn=>interval=fn};
 const usage=new Function(...Object.keys(deps),source+'\nreturn usage;')(...Object.values(deps));
 assert.equal(requests.length,0);assert.equal(node('#usage-card').hidden,false);assert.equal(data.get('meat-usage-prompt-seen-v1'),'yes');
 node('#usage-consent').checked=true;node('#usage-consent').onchange();assert.equal(requests.length,1);
 clock=15000;interval();assert.equal(JSON.parse(requests.at(-1)[1].body).properties.active_seconds,15);
 document.visibilityState='hidden';docHandlers.visibilitychange();const hiddenCount=requests.length;clock=90000;interval();assert.equal(requests.length,hiddenCount);
 data.set(CONSENT_KEY,'no');winHandlers.storage({key:CONSENT_KEY});document.visibilityState='visible';docHandlers.visibilitychange();usage.track('editor_opened');assert.equal(requests.length,hiddenCount);assert.equal(node('#usage-consent').checked,false);
});

test('inline prompt appears once; both choices survive reload and settings can reverse them',async()=>{
 const {readFile}=await import('node:fs/promises');
 const source=(await readFile(new URL('../dist/usage-browser.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'').replace('export const usage=','const usage=');
 function boot(data,enabled=true){
  const nodes=new Map(),sent=[];
  const node=k=>{if(!nodes.has(k))nodes.set(k,{scrollIntoView(){this.scrolled=true;}});return nodes.get(k);};
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const config={projectToken:enabled?'phc_test':'',region:'US',allowedOrigins:['https://pilot.test']};
  const deps={usageConfig:config,configured,createUsage,posthogTransport,CONSENT_KEY,window:{localStorage:storage,addEventListener(){}},document:{visibilityState:'visible',hasFocus:()=>true,querySelector:node,addEventListener(){}},location:{origin:'https://pilot.test'},fetch:(...args)=>{sent.push(args);return Promise.resolve();},setInterval(){}};
  new Function(...Object.keys(deps),source)(...Object.values(deps));return {node,sent};
 }
 const untouched=new Map();assert.equal(boot(untouched,false).node('#usage-card').hidden,true);assert.equal(untouched.size,0);
 const first=boot(untouched);assert.equal(first.node('#usage-card').hidden,false);first.node('#usage-details').onclick();assert.equal(first.node('#usage-settings').open,true);assert.equal(first.sent.length,0);
 assert.equal(boot(untouched).node('#usage-card').hidden,true,'reload without a choice does not nag or opt in');
 for(const [button,choice] of [['#usage-allow','yes'],['#usage-later','no']]){
  const data=new Map(),a=boot(data);a.node(button).onclick();assert.equal(a.node('#usage-card').hidden,true);assert.equal(data.get(CONSENT_KEY),choice);
  const b=boot(data);assert.equal(b.node('#usage-card').hidden,true);assert.equal(b.node('#usage-consent').checked,choice==='yes');
  b.node('#usage-consent').checked=choice!=='yes';b.node('#usage-consent').onchange();assert.equal(data.get(CONSENT_KEY),choice==='yes'?'no':'yes');assert.equal(b.node('#usage-card').hidden,true);
 }
});
