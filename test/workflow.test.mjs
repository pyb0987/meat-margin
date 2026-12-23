import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as model from '../dist/model.mjs';
import {savedChangeFlags} from '../dist/usage.mjs';

// Execute the shipped app handlers. Only DOM/storage are substituted; expected
// numbers below are fixed independent examples, not computed by the app.
const source=(await readFile(new URL('../dist/app.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
const fixture={id:'p',name:'Test product',cost:19000,loss:10,price:3000,quantity:7};
async function harness(quantity=7,preferences=new Map()){
 const nodes=new Map(),sessions=new Map(),timers=[],events=[];
 const node=key=>{if(!nodes.has(key))nodes.set(key,{value:'',textContent:'',innerHTML:'',disabled:false,classList:{toggle(){}},addEventListener(type,handler){this['on'+type]=handler;},setAttribute(k,v){this[k]=v;},focus(){this.focused=true;document.activeElement=this;nodes.get('#product-form')?.onfocusin?.({target:this});},select(){this.selected=true;},setSelectionRange(start,end){this.selected=true;this.selectionStart=start;this.selectionEnd=end;},inputMode:'decimal',blur(){this.blurred=true;},checkValidity(){return this.valid!==false;},reportValidity(){this.reported=true;},closest(){return this.closedSection||this.hidden?{}:null;},getClientRects(){return this.hidden?[]:[{}];},tagName:'INPUT',scrollIntoView(){},showModal(){},close(){}});return nodes.get(key);};
 const controls=['#cost','#price','#quantity','#loss-input','#loss-minus','#loss-plus','#apply-margin','#reset-draft','#back-products','#save-product'];
 const historyButton={dataset:{event:''}};
 const inputKeys=['#product-name','#cost','#loss-input','#price','#target-margin','#quantity'];
 const document={querySelector:node,querySelectorAll:selector=>selector==='#product-form input'?inputKeys.map(node):selector==='#product-form input, #product-form button'?controls.map(node):selector==='[data-event]'?[historyButton]:[]};
 const initial=model.saveProduct(model.emptyState(),{...fixture,quantity},'2026-11-26T00:00:00Z');
 historyButton.dataset.event=initial.history[0].id;
 let resolve,reject,persisted=initial;
 const writeState=next=>new Promise((yes,no)=>{resolve=()=>{persisted=next;yes();};reject=no;});
 const deps={...model,savedChangeFlags,usage:{track:(event,props={})=>events.push({event,props})},document,setTimeout:fn=>timers.push(fn),localStorage:{getItem:k=>preferences.get(k)??null,setItem:(k,v)=>preferences.set(k,v)},window:{addEventListener(){}},innerWidth:390,sessionStorage:{getItem:k=>sessions.get(k),setItem:(k,v)=>sessions.set(k,v),removeItem:k=>sessions.delete(k)},confirm:()=>true,navigator:{},openStore:async()=>initial,writeState};
 const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
 const app=await new AsyncFunction(...Object.keys(deps),source+'\nreturn {selectProduct,renderHistory,changeProductDeletion,get:()=>({state,draft,base,busy})};')(...Object.values(deps));
 app.selectProduct('p');
 return {app,node,controls,historyButton,sessions,events,flushTimers:()=>{while(timers.length)timers.shift()();},input:(name,value,badInput=false)=>node('#product-form').oninput({target:{name,value,validity:{badInput}}}),save:()=>node('#product-form').onsubmit({preventDefault(){}}),resolve:()=>resolve(),reject:()=>reject(Error('Test write failure')),persisted:()=>persisted};
}

test('pending save locks edits and draft-replacing actions; success unlocks exact snapshot',async()=>{
 const h=await harness();h.input('price','3100');h.app.renderHistory();const pending=h.save();
 assert.equal(h.app.get().busy,true);
 for(const key of h.controls)assert.equal(h.node(key).disabled,true,key);
 assert.equal(h.node('#save-product').textContent,'저장 중…');
 h.input('price','3200');h.node('#loss-plus').onclick();h.node('#apply-margin').onclick();
 h.node('#reset-draft').onclick();h.node('#back-products').onclick();h.app.selectProduct(null);h.historyButton.onclick();
 assert.equal(h.app.get().draft.price,3100);assert.equal(h.app.get().draft.loss,10);assert.equal(h.app.get().draft.id,'p');
 h.resolve();await pending;
 assert.equal(h.persisted().products[0].price,3100);assert.equal(h.persisted().history.length,2);
 assert.equal(h.app.get().draft.price,3100);assert.equal(h.app.get().busy,false);assert.equal(h.node('#price').disabled,false);
 assert.equal(h.node('#save-product').disabled,true);assert.equal(h.sessions.has('meat-draft-v1'),false);
 h.input('price','3200');assert.equal(h.app.get().draft.price,3200);
});

test('failed save unlocks controls and retains recoverable draft and original history',async()=>{
 const h=await harness();h.input('price','3100');const pending=h.save();h.reject();await pending;
 assert.equal(h.app.get().busy,false);assert.equal(h.node('#price').disabled,false);assert.equal(h.node('#save-product').disabled,false);
 assert.equal(h.app.get().draft.price,3100);assert.equal(h.persisted().products[0].price,3000);assert.equal(h.app.get().state.history.length,1);
 assert.equal(JSON.parse(h.sessions.get('meat-draft-v1')).draft.price,3100);
 assert.match(h.node('#notice').textContent,/저장하지 못/);
 const retry=h.save();h.resolve();await retry;assert.equal(h.persisted().products[0].price,3100);
});

test('blank optional quantity retains unit pricing, persists compatibly, and matches history',async()=>{
 const h=await harness();h.input('quantity','');
 assert.equal(h.app.get().draft.quantity,0);assert.equal(h.node('#margin-result').textContent,'29.63%');
 assert.equal(h.node('#profit-result').textContent,'8,889원');assert.equal(h.node('#profit-label').textContent,'판매 가능 1kg당 이익');
 assert.equal(h.node('#save-product').disabled,false);
 const pending=h.save();h.resolve();await pending;h.app.renderHistory();
 assert.match(h.node('#history-view').innerHTML,/<span>판매 가능 1kg당 이익<\/span><b>8,889원<\/b>/);
 assert.doesNotMatch(h.node('#history-view').innerHTML,/<span>예상 이익<\/span><b>0원<\/b>/);
 assert.equal(h.persisted().products[0].quantity,0);assert.doesNotThrow(()=>model.validateBackup(JSON.parse(JSON.stringify(h.persisted()))));
 h.app.selectProduct('p');assert.match(h.node('#editor-panel').innerHTML,/name="quantity"[^>]*value=""/);
 h.input('quantity','7');assert.equal(h.node('#profit-result').textContent,'56,000원');assert.equal(h.node('#profit-label').textContent,'전체 예상 이익');
});

test('legacy zero quantity and positive quantity history have explicit matching profit basis',async()=>{
 for(const [quantity,label,value] of [[0,'판매 가능 1kg당 이익','8,889원'],[7,'전체 예상 이익','56,000원']]){
  const h=await harness(quantity);h.app.renderHistory();
  assert.equal(h.node('#profit-label').textContent,label);assert.equal(h.node('#profit-result').textContent,value);
  assert.ok(h.node('#history-view').innerHTML.includes(`<span>${label}</span><b>${value}</b>`));
 }
});

test('invalid quantity and required blank pricing inputs remain invalid',async()=>{
 for(const [name,value,badInput] of [['quantity','-1',false],['quantity','',true],['quantity','garbage',false],['cost','',false],['price','',false]]){
  const h=await harness();h.input(name,value,badInput);
  assert.equal(h.node('#save-product').disabled,true,`${name}/${value}`);assert.equal(h.node('#profit-result').textContent,'—');
 }
});

test('target margin survives reopening and reload without changing price or history',async()=>{
 const prefs=new Map(),h=await harness(7,prefs);
 const enter=value=>h.node('#target-margin').oninput({target:{value,validity:{badInput:false}}});
 enter('40');h.app.selectProduct('p');
 assert.match(h.node('#editor-panel').innerHTML,/id="target-margin"[^>]*value="40"/);
 assert.equal(h.app.get().draft.price,3000);assert.equal(h.app.get().state.history.length,1);
 enter('100');enter('');enter('-1');
 const reloaded=await harness(7,prefs);
 assert.match(reloaded.node('#editor-panel').innerHTML,/id="target-margin"[^>]*value="40"/);
 reloaded.app.selectProduct(null);
 assert.match(reloaded.node('#editor-panel').innerHTML,/id="target-margin"[^>]*value="30"/);
 prefs.set('meat-target-v1:p','"invalid"');
 const corrupt=await harness(7,prefs);
 assert.match(corrupt.node('#editor-panel').innerHTML,/id="target-margin"[^>]*value="30"/);
});

test('untouched new form uses neutral prompt while invalid edits still validate',async()=>{
 const h=await harness();h.app.selectProduct(null);
 assert.equal(h.node('#form-error').textContent,'');
 assert.equal(h.node('#result-basis').textContent,'원가와 판매가를 입력하면 계산해 드려요.');
 assert.equal(h.node('#save-product').disabled,true);
 h.input('name','New product');assert.equal(h.node('#form-error').textContent,'');
 h.input('cost','-1');assert.notEqual(h.node('#form-error').textContent,'');
 h.input('cost','19000');h.input('price','3000');
 assert.equal(h.node('#margin-result').textContent,'29.63%');
 assert.equal(h.node('#form-error').textContent,'');
});

test('history renders omitted weight as missing in changes and snapshots',async()=>{
 const h=await harness(0);h.app.renderHistory();
 const html=h.node('#history-view').innerHTML;
 assert.match(html,/<span>손질 전 중량<\/span><strong>미입력<\/strong>/);
 assert.match(html,/<span>손질 전 중량<\/span><b>미입력<\/b>/);
 assert.doesNotMatch(html,/>0 kg</);
 assert.equal(h.app.get().state.products[0].quantity,0);
});

test('invalid loss reveals its editor and keeps saving disabled until corrected',async()=>{
 const h=await harness();h.node('#loss-editor').hidden=true;
 h.input('loss','100');
 assert.equal(h.node('#loss-editor').hidden,false);
 assert.equal(h.node('#edit-loss')['aria-expanded'],'true');
 assert.equal(h.node('#loss-summary-value').textContent,'손실률 확인');
 assert.equal(h.node('#save-product').disabled,true);
 h.input('loss','15');
 assert.equal(h.node('#loss-summary-value').textContent,'1회 평균 15%');
 assert.equal(h.node('#save-product').disabled,false);
 assert.equal(h.node('#margin-result').textContent,'25.49%');
});

test('Enter advances visible inputs without saving or applying target price',async()=>{
 const h=await harness();h.input('cost','20000');
 h.node('#product-name').hidden=true;h.node('#loss-input').hidden=true;h.node('#target-margin').hidden=true;
 const press=(key,extra={})=>{const event={key:'Enter',target:h.node(key),preventDefault(){this.prevented=true;},...extra};h.node('#product-form').onkeydown(event);return event;};
 assert.equal(press('#cost').prevented,true);assert.equal(h.node('#price').focused,true);assert.equal(h.node('#price').selected,true);
 h.node('#price').selected=false;h.flushTimers();assert.equal(h.node('#price').selected,true);
 press('#price');assert.equal(h.node('#quantity').focused,true);
 h.node('#quantity').selected=false;h.node('#cost').focus();h.flushTimers();assert.equal(h.node('#quantity').selected,false);
 press('#quantity');assert.equal(h.node('#quantity').blurred,true);
 h.node('#loss-input').hidden=false;press('#cost');assert.equal(h.node('#loss-input').focused,true);
 h.node('#target-margin').hidden=false;press('#target-margin');
 assert.equal(h.app.get().draft.price,3000);assert.equal(h.persisted().history.length,1);
 assert.equal(h.app.get().busy,false);
});
test('Enter respects invalid input, composition, held keys and button activation',async()=>{
 const h=await harness(),input=h.node('#cost'),press=extra=>{const e={key:'Enter',target:input,preventDefault(){this.prevented=true;},...extra};h.node('#product-form').onkeydown(e);return e;};
 input.valid=false;press();assert.equal(input.reported,true);assert.notEqual(h.node('#price').focused,true);
 assert.equal(press({isComposing:true}).prevented,undefined);
 assert.equal(press({keyCode:229}).prevented,undefined);
 assert.equal(press({target:{tagName:'BUTTON'}}).prevented,undefined);
 input.valid=true;assert.equal(press({repeat:true}).prevented,true);assert.notEqual(h.node('#price').focused,true);
});

test('numeric focus selects the whole value without an Enter event',async()=>{
 const h=await harness(),quantity=h.node('#quantity');quantity.value='100.5';
 quantity.focus();h.flushTimers();
 assert.equal(quantity.selectionStart,0);assert.equal(quantity.selectionEnd,5);
 assert.equal(h.persisted().history.length,1);
 quantity.focus();quantity.value='2';quantity.selected=false;h.flushTimers();
 assert.equal(quantity.selected,false,'deferred selection cannot interrupt changed input');
});
test('text numeric fields reject nondecimal values and retain decimal calculations',async()=>{
 const h=await harness();
 for(const raw of ['abc',' ','0x10','Infinity','1,000','-2']){
  h.input('quantity',raw);assert.ok(Number.isNaN(h.app.get().draft.quantity),raw);
  await h.save();assert.equal(h.persisted().history.length,1);
 }
 h.input('quantity','2.5');assert.equal(h.app.get().draft.quantity,2.5);
 const pending=h.save();h.resolve();await pending;
 assert.equal(h.persisted().products[0].quantity,2.5);
 h.node('#target-margin').value='0x10';h.node('#apply-margin').onclick();
 assert.equal(h.app.get().draft.price,3000);
});


test('Next skips collapsed details even when their inputs retain layout rectangles',async()=>{
 const h=await harness(),target=h.node('#target-margin'),quantity=h.node('#quantity');
 quantity.value='100';target.closedSection=true;
 const press=()=>h.node('#product-form').onkeydown({key:'Enter',target:h.node('#price'),preventDefault(){}});
 assert.equal(target.getClientRects().length,1);
 press();assert.equal(quantity.focused,true);assert.equal(target.focused,undefined);
 assert.equal(quantity.selectionEnd,3);
 quantity.focused=false;target.closedSection=false;
 press();assert.equal(target.focused,true);assert.equal(quantity.focused,false);
 assert.equal(h.persisted().history.length,1);
});

test('delete waits for storage, retains draft on failure, and restores original history',async()=>{
 const h=await harness();h.input('price','3100');
 const failed=h.app.changeProductDeletion('p',true);
 assert.equal(h.app.get().busy,true);assert.equal(h.persisted().deletedProductIds,undefined);
 h.reject();await failed;
 assert.equal(h.app.get().draft.price,3100);assert.equal(h.app.get().busy,false);
 const deletion=h.app.changeProductDeletion('p',true);h.resolve();await deletion;
 assert.deepEqual(h.persisted().deletedProductIds,['p']);assert.equal(h.app.get().draft,null);
 assert.equal(h.node('#product-count').textContent,0);h.app.renderHistory();
 assert.match(h.node('#history-view').innerHTML,/0건/);
 const restoration=h.app.changeProductDeletion('p',false);h.resolve();await restoration;
 assert.deepEqual(h.persisted().deletedProductIds,[]);assert.equal(h.node('#product-count').textContent,1);
 assert.equal(h.persisted().products[0].price,3000);assert.equal(h.persisted().history.length,1);
});
test('backup import previews before replacing and retains state on failed write',async()=>{
 const h=await harness();const original=structuredClone(h.persisted());
 const imported=model.setProductDeleted(original,'p',true);
 const upload={target:{files:[{size:1000,text:async()=>JSON.stringify(imported)}],value:'sample.json'}};
 await h.node('#import-file').onchange(upload);
 assert.equal(h.persisted().deletedProductIds,undefined,'preview cannot write');
 const failed=h.node('#confirm-import').onclick();h.reject();await failed;
 assert.deepEqual(h.persisted(),original);assert.match(h.node('#backup-error').textContent,/Test write failure/);
 const pending=h.node('#confirm-import').onclick();h.resolve();await pending;
 assert.deepEqual(h.persisted().deletedProductIds,['p']);assert.equal(h.persisted().revision,original.revision+1);
 assert.deepEqual(h.persisted().history,original.history);
 const beforeInvalid=structuredClone(h.persisted());
 await h.node('#import-file').onchange({target:{files:[{size:10,text:async()=>'{broken'}],value:'bad.json'}});
 assert.deepEqual(h.persisted(),beforeInvalid);assert.ok(h.node('#backup-error').textContent);
});

test('analytics emits committed changes only, no values, and failure does not count as saved',async()=>{
 const h=await harness();h.events.length=0;h.input('price','3100');let pending=h.save();assert.equal(h.events.length,0);h.reject();await pending;
 assert.deepEqual(h.events.map(e=>e.event),['save_failed']);h.events.length=0;pending=h.save();h.resolve();await pending;
 assert.deepEqual(h.events.map(e=>e.event),['product_saved']);assert.equal(h.events[0].props.price_changed,true);assert.equal(h.events[0].props.calculated_margin_changed,true);assert.equal(h.events[0].props.cost_changed,false);
 assert.ok(Object.values(h.events[0].props).every(v=>typeof v==='boolean'));
 h.events.length=0;h.input('price','3200');h.input('price','3100');await h.save();assert.equal(h.events.length,0);
});

test('loss input previews one reading, preserves retries and skips unchanged fields',async()=>{
 const h=await harness(100);
 const enter=value=>h.input('loss',value);
 const save=async()=>{const task=h.save();h.resolve();await task;};
 enter('100');assert.equal(h.node('#save-product').disabled,true);
 enter('12');assert.equal(h.node('#profit-result').textContent,'740,000원');
 h.node('#cancel-reading').onclick();assert.equal(h.app.get().draft.loss,10);
 enter('10');assert.equal(h.node('#save-product').disabled,false);
 const fail=h.save();h.reject();await fail;
 assert.equal(model.measurements(h.persisted(),'p').length,0);
 await save();
 enter('1');enter('12');assert.equal(h.node('#profit-result').textContent,'770,000원');
 await save();
 h.input('price','3100');h.input('quantity','80');await save();
 assert.deepEqual(model.measurements(h.persisted(),'p').map(r=>r.rate),[12,10]);
 h.node('#loss-plus').onclick();h.node('#loss-plus').onclick();await save();
 assert.deepEqual(model.measurements(h.persisted(),'p').map(r=>r.rate),[13,12,10]);
 enter('0');await save();
 assert.equal(h.app.get().draft.loss,8.75);
});
