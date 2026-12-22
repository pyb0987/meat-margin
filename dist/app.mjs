import {measurements,averageLoss,emptyState,calculate,priceForMargin,totals,saveProduct,sameProduct,validateBackup,activeProducts,setProductDeleted} from './model.mjs';
import {openStore,writeState} from './store.mjs';
import {usage} from './usage-browser.mjs';
import {savedChangeFlags} from './usage.mjs';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const won=n=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:0}).format(n)+'원', num=n=>new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2}).format(n), pct=n=>n===null?'—':num(n)+'%';
const date=s=>new Date(s).toLocaleString('ko-KR',{year:'numeric',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
let state=emptyState(),draft=null,base=null,activeTab='products',ready=false,busy=false,pricingTouched=false;
const targetMargins=new Map();
const decimalPattern='([0-9]+([.][0-9]*)?|[.][0-9]+)';
function decimalValue(value){return new RegExp('^'+decimalPattern+'$').test(value)?Number(value):NaN;}
function validTarget(value){return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<100;}
function targetFor(id){if(targetMargins.has(id))return targetMargins.get(id);try{const value=JSON.parse(localStorage.getItem('meat-target-v1:'+id));if(validTarget(value)){targetMargins.set(id,value);return value;}}catch{}return 30;}
function rememberTarget(id,value){if(!validTarget(value))return;targetMargins.set(id,value);try{localStorage.setItem('meat-target-v1:'+id,JSON.stringify(value));}catch{}}
function notify(message,error=false){$('#notice').textContent=message;$('#notice').className=error?'visible error':'visible';}
function dirty(){return draft&&(!!draft.lossEdit||!sameProduct(base,draft));}
function rememberDraft(){try{sessionStorage.setItem('meat-draft-v1',JSON.stringify({draft,base}));}catch{}}
function forgetDraft(){try{sessionStorage.removeItem('meat-draft-v1');}catch{}}
function newDraft(){return {id:crypto.randomUUID(),name:'',cost:0,loss:10,price:0,quantity:0};}
function canLeave(){if(busy)return false;if(!dirty())return true;const leave=confirm('저장하지 않은 수정이 있어요. 수정을 버리고 이동할까요?');if(leave)usage.track('edit_discarded');return leave;}
function selectProduct(id){if(!canLeave())return;usage.track('editor_opened');pricingTouched=false;base=state.products.find(p=>p.id===id)??null;draft=base?structuredClone(base):newDraft();rememberDraft();renderList();renderEditor();if(innerWidth<800)$('#editor-panel').scrollIntoView({behavior:'smooth',block:'start'});}
function field(label,key,unit,extra=''){return `<label class="field"><span>${label.replace(' (선택)','')}</span><div class="input-unit"><input name="${key}" aria-label="${label}" type="text" pattern="${decimalPattern}" autocomplete="off" enterkeyhint="${key==='quantity'?'done':'next'}" inputmode="decimal" value="${key==='quantity'&&draft[key]===0?'':esc(draft[key])}" ${extra}><span>${unit}</span></div></label>`;}
function renderList(){
 $('#product-count').textContent=activeProducts(state).length;$('#sample-box').hidden=state.products.length>0;
 const q=$('#search').value.trim().toLowerCase(),items=activeProducts(state).filter(p=>p.name.toLowerCase().includes(q));
 $('#product-list').innerHTML=items.length?items.map(p=>`<button class="product-row ${draft?.id===p.id?'selected':''}" data-product="${esc(p.id)}"><span class="product-mark">${esc(p.name.slice(0,1))}</span><span class="product-info"><strong>${esc(p.name)}</strong><small>마진 ${pct(calculate(p).margin)} · 손실 ${num(p.loss)}%</small></span><span class="product-price">${won(p.price)}<small>/ 100g</small></span></button>`).join(''):`<div class="list-empty">${q?'검색 결과가 없어요.':'아직 등록한 품목이 없어요.'}</div>`;
 document.querySelectorAll('[data-product]').forEach(b=>b.onclick=()=>selectProduct(b.dataset.product));
 const deleted=state.products.filter(p=>(state.deletedProductIds??[]).includes(p.id));
 $('#deleted-products').innerHTML=deleted.length?`<details class="deleted-products"><summary>삭제한 품목 ${deleted.length}개</summary><p class="muted">복원하면 가격과 변경 기록을 다시 볼 수 있어요.</p>${deleted.map(p=>`<div class="deleted-row"><span>${esc(p.name)}</span><button type="button" class="secondary" data-restore-product="${esc(p.id)}" aria-label="${esc(p.name)} 복원">복원</button></div>`).join('')}</details>`:'';
 document.querySelectorAll('[data-restore-product]').forEach(b=>b.onclick=()=>changeProductDeletion(b.dataset.restoreProduct,false));
}
async function changeProductDeletion(id,deleted){
 if(!ready||busy)return;
 const product=state.products.find(p=>p.id===id);if(!product)return;
 if(!deleted&&!canLeave())return;
 busy=true;updateResults();
 try{
  const next=setProductDeleted(state,id,deleted);await writeState(next,state.revision);state=next;usage.track(deleted?'product_deleted':'product_restored');
  draft=null;base=null;forgetDraft();renderList();renderEditor();showTab('products');
  notify(deleted?'품목을 삭제했어요. 목록 아래 삭제한 품목에서 복원할 수 있어요.':'품목과 변경 기록을 복원했어요.');
 }catch(e){notify(e.message,true);}finally{busy=false;updateResults();}
}
function lossPanel(){
 const readings=measurements(state,draft.id);
 return `<div id="loss-editor" ${draft.lossEdit?'':'hidden'}>
  <div class="measurement-row">
   <label for="actual-loss" id="actual-label">실측 손실률</label>
   <div class="input-unit"><input id="actual-loss" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="새 기록" value="${esc(draft.lossEdit?.raw??'')}"><span>%</span></div>
   <button type="button" id="save-reading" class="primary">저장</button>
  </div>
  <div id="reading-error" class="error" role="alert"></div>
  <div class="reading-tools">
   <button type="button" id="use-average"></button>
   <button type="button" id="cancel-reading">취소</button>
  </div>
  <details id="reading-history" ${readings.length?'':'hidden'}><summary>실측 기록 ${readings.length}건</summary>
   ${readings.map((r,i)=>`<div class="reading-item"><span>${date(r.at)}</span><b>${pct(r.rate)}</b><button type="button" data-correct="${i}">수정</button><button type="button" data-remove="${i}">삭제</button></div>`).join('')}
  </details>
  <div class="loss-row"><label for="loss-input">직접 적용</label>`;
}
function setupReadings(){
 const input=$('#actual-loss'), readings=measurements(state,draft.id);
 function stage(raw,targetId,remove=false){
  if(busy)return;
  const previous=draft.lossEdit?.previous??(validTarget(draft.loss)?draft.loss:base?.loss??10);
  draft.loss=previous;
  delete draft.lossEdit;
  if(raw!==''||targetId!==undefined){
   const rate=remove?null:decimalValue(raw);
   draft.lossEdit={raw,targetId,previous,rate,remove};
   if(remove||validTarget(rate)){
    const fallback=remove?state.history.find(h=>h.id===targetId)?.before?.loss:undefined;
    draft.loss=averageLoss(readings,draft.lossEdit).rate??fallback??previous;
   }
  }
  $('#loss-input').value=draft.loss;
  rememberDraft();updateResults();
 }
 input.oninput=()=>stage(input.value,draft.lossEdit?.targetId);
 $('#cancel-reading').onclick=()=>{input.value='';stage('');};
 $('#save-reading').onclick=()=>$('#product-form').requestSubmit();
 $('#use-average').onclick=()=>{
  if(busy||draft.lossEdit)return;
  draft.loss=averageLoss(readings).rate;
  $('#loss-input').value=draft.loss;rememberDraft();updateResults();
 };
 for(const button of document.querySelectorAll('[data-correct], [data-remove]')){
  button.onclick=()=>{
   if(busy||draft.lossEdit)return;
   const remove=button.dataset.remove!==undefined;
   const r=readings[button.dataset.remove??button.dataset.correct];
   if(remove&&!confirm(date(r.at)+' 실측 '+pct(r.rate)+' 기록을 삭제할까요? 저장하면 반영돼요.'))return;
   $('#reading-history').open=false;
   input.value=String(r.rate);
   stage(input.value,r.id,remove);
   if(!remove)input.focus();
  };
 }
}
function updateReadings(){
 const edit=draft.lossEdit,remove=edit?.remove===true;
 const invalid=!!edit&&!remove&&!validTarget(edit.rate);
 const avg=averageLoss(measurements(state,draft.id),invalid?undefined:edit);
 const applied=avg.count>0&&draft.loss===avg.rate;
 $('#actual-label').textContent=remove?'실측 삭제':edit?.targetId!==undefined?'실측 수정':'실측 손실률';
 $('#actual-loss').disabled=busy||remove;
 if(invalid){$('#loss-editor').hidden=false;$('#edit-loss').setAttribute('aria-expanded','true');}
 $('#save-reading').disabled=busy||!edit||invalid||!draft.name.trim()||!(draft.price>0)||!(draft.cost>=0)||!(draft.quantity>=0);
 $('#save-reading').textContent=base?'변경 저장':'품목 저장';
 $('#cancel-reading').hidden=!edit;
 $('#reading-history').hidden=!!edit||!avg.count;
 $('#reading-error').textContent=invalid?'실측값은 0% 이상, 100% 미만으로 입력해 주세요.':'';
 $('#use-average').hidden=!avg.count;
 $('#use-average').disabled=busy||!!edit||applied;
 $('#use-average').textContent=`최근 ${avg.count}회 평균 ${pct(avg.rate)}`+(applied?' 적용 중': ' 적용');
 if(applied)$('#loss-summary-value').textContent=`${avg.count}회 평균 ${pct(avg.rate)}`;
 $('#loss-input').disabled=busy||!!edit;
 if(edit){
  $('#loss-minus').disabled=$('#loss-plus').disabled=true;
  if(!busy)$('#save-product').textContent=base?'변경 저장':'품목 저장';
 }
 if(invalid)$('#save-product').disabled=true;
 return invalid;
}
function renderEditor(){
 $('.page-heading').hidden=!!draft||state.products.length>0||activeTab!=='products';
 $('.product-panel').hidden=!!draft;
 $('#editor-panel').hidden=!draft;
 if(!draft)return;
 $('#editor-panel').innerHTML=`<form id="product-form"><button type="button" id="back-products" class="back-products">품목 목록</button><div class="editor-heading"><div class="product-title"><h2 id="product-title" ${base?'':'hidden'}>${esc(draft.name)}</h2><input id="product-name" name="name" aria-label="품목명" enterkeyhint="next" placeholder="품목명 입력" maxlength="60" value="${esc(draft.name)}" ${base?'hidden':''} required><button type="button" id="edit-name" class="edit-name" aria-label="품목명 수정" ${base?'':'hidden'}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m16 3 5 5-12 12-6 1 1-6Z M14 5l5 5"/></svg></button></div><span id="draft-status" class="draft-badge">${base?'저장된 값':'작성 중'}</span></div>${field('매입 원가','cost','원 / kg')}<div class="cost-assumptions"><div class="adjusted-line"><span>손질 후 원가</span><strong id="adjusted">—</strong></div><button type="button" id="edit-loss" class="loss-summary" aria-expanded="false" aria-controls="loss-editor"><span id="loss-summary-value">손실 ${num(draft.loss)}%</span><span class="loss-edit-label">실측 +</span></button></div>${lossPanel()}<div class="loss-stepper"><button type="button" id="loss-minus" aria-label="손실률 1%p 줄이기">−</button><div><input id="loss-input" name="loss" aria-label="직접 적용 손실률" type="text" pattern="${decimalPattern}" autocomplete="off" enterkeyhint="next" inputmode="decimal" value="${esc(draft.loss)}"><span>%</span></div><button type="button" id="loss-plus" aria-label="손실률 1%p 늘리기">+</button></div></div></div><div class="field-grid selling-fields">${field('판매가','price','원 / 100g','required')}<div class="previous-price"><span>마지막 저장 판매가</span><strong>${base?won(base.price):'아직 없어요'}</strong><small id="price-delta"></small></div></div><details class="target-details"><summary>목표 마진으로 판매가 계산하기</summary><div class="target-row"><label class="field"><span>목표 마진</span><div class="input-unit"><input id="target-margin" aria-label="목표 마진" type="text" pattern="${decimalPattern}" autocomplete="off" enterkeyhint="next" inputmode="decimal" value="${targetFor(draft.id)}"><span>%</span></div></label><button type="button" id="apply-margin" class="secondary">판매가에 적용</button></div><p>1원 단위로 올림합니다. 적용 후 판매가를 자유롭게 조정하세요.</p></details>${field('손질 전 중량 (선택)','quantity','kg','placeholder="선택"')}<details class="calculation-details"><summary>계산 내역 · 가정 보기</summary><div id="quantity-results" class="quantity-results"></div><p class="per-kg">판매 가능 고기 1kg당 이익 <strong id="kg-result">—</strong></p><p class="assumption">손질 후 전량 판매 기준 · 기타 비용 제외<br>중량이 없으면 1kg당 예상 이익을 표시해요.</p></details><p id="form-error" class="error" role="alert"></p><div class="pricing-footer"><div class="live-results" role="status" aria-live="polite" aria-atomic="true"><div><span>예상 마진율</span><strong id="margin-result">—</strong></div><div><span id="profit-label">예상 이익</span><strong id="profit-result">—</strong></div><small id="result-basis">전량 판매 · 기타 비용 제외</small></div><div class="save-bar"><span id="save-help">계산은 즉시, 기록은 저장할 때.</span><div><button type="button" id="reset-draft" class="secondary">되돌리기</button><button type="submit" id="save-product" class="primary">${base?'변경 저장':'품목 저장'}</button></div></div></div>${base?'<button type="button" id="delete-product" class="delete-product">품목 삭제</button><div id="delete-confirmation" class="delete-confirmation" hidden><p>이 품목을 삭제할까요? 작성 중인 수정은 버려지고, 저장된 가격과 기록은 삭제한 품목에서 복원할 수 있어요.</p><button type="button" id="confirm-delete" class="secondary">삭제하기</button> <button type="button" id="cancel-delete" class="secondary">취소</button></div>':''}</form>`;
 if(base){$('#delete-product').onclick=()=>{if(!busy)$('#delete-confirmation').hidden=false;};$('#cancel-delete').onclick=()=>{$('#delete-confirmation').hidden=true;};$('#confirm-delete').onclick=()=>changeProductDeletion(base.id,true);}
 setupReadings();
 $('#edit-loss').setAttribute('aria-expanded',String(!!draft.lossEdit));
 $('#edit-loss').onclick=()=>{if(busy)return;const editor=$('#loss-editor');editor.hidden=!editor.hidden;$('#edit-loss').setAttribute('aria-expanded',String(!editor.hidden));if(!editor.hidden)$('#actual-loss').focus();};
 const nameInput=$('#product-name');
 $('#edit-name').onclick=()=>{if(busy)return;$('#product-title').hidden=true;$('#edit-name').hidden=true;nameInput.hidden=false;nameInput.focus();nameInput.select();};
 nameInput.onblur=()=>{if(!draft.name.trim())return;$('#product-title').textContent=draft.name;$('#product-title').hidden=false;$('#edit-name').hidden=false;nameInput.hidden=true;};
 // Native keyboard Next can move focus without dispatching an Enter keydown.
 $('#product-form').addEventListener('focusin',e=>{
  const input=e.target;
  if(input.tagName!=='INPUT'||input.inputMode!=='decimal'||busy)return;
  const value=input.value;
  input.setSelectionRange(0,value.length);
  setTimeout(()=>{if(document.activeElement===input&&input.value===value)input.setSelectionRange(0,value.length);},0);
 });
 $('#product-form').onkeydown=e=>{
  if(e.key!=='Enter'||e.target.tagName!=='INPUT'||e.isComposing||e.keyCode===229)return;
  e.preventDefault();
  if(busy||e.repeat)return;
  if(e.target.id==='actual-loss'){e.target.blur();return;}
  if(!e.target.checkValidity()){e.target.reportValidity();return;}
  const inputs=[...document.querySelectorAll('#product-form input')].filter(input=>input.id!=='actual-loss'&&!input.disabled&&!input.closest('details:not([open]), [hidden]')&&input.getClientRects().length);
  const next=inputs[inputs.indexOf(e.target)+1];
  if(next)next.focus();else e.target.blur();
 };
 $('#target-margin').oninput=e=>{if(!busy&&e.target.value!==''&&!e.target.validity?.badInput)rememberTarget(draft.id,decimalValue(e.target.value));};
 $('#back-products').onclick=()=>{if(!canLeave())return;draft=null;base=null;forgetDraft();renderList();renderEditor();};
 for(const [id,delta] of [['loss-minus',-1],['loss-plus',1]])$('#'+id).onclick=()=>{if(busy||!Number.isFinite(draft.loss))return;pricingTouched=true;draft.loss=Math.round(Math.min(99.999,Math.max(0,draft.loss+delta))*1000)/1000;$('#loss-input').value=draft.loss;rememberDraft();updateResults();};
 $('#product-form').oninput=e=>{if(busy)return;if(e.target.name){if(e.target.name!=='name')pricingTouched=true;draft[e.target.name]=e.target.name==='name'?e.target.value:(e.target.validity?.badInput?NaN:e.target.value===''?(e.target.name==='quantity'?0:NaN):decimalValue(e.target.value));rememberDraft();updateResults();}};
 $('#product-form').onsubmit=async e=>{e.preventDefault();if(busy||!ready||updateReadings())return;pricingTouched=true;try{const next=saveProduct(state,draft);if(next===state)return;const wasExisting=!!base,changes=savedChangeFlags(base,next.products.find(p=>p.id===draft.id));busy=true;updateResults();await writeState(next,state.revision);usage.track(wasExisting?'product_saved':'product_created',changes);state=next;base=state.products.find(p=>p.id===draft.id);draft=structuredClone(base);forgetDraft();renderList();renderEditor();notify('저장했어요. 다음 계산은 이 값으로 시작해요.');navigator.storage?.persist?.().catch(()=>{});}catch(e){usage.track('save_failed');$('#form-error').textContent=e.message;notify('저장하지 못했어요. 입력한 내용은 그대로 있어요.',true);}finally{busy=false;updateResults();}};
 $('#apply-margin').onclick=()=>{if(busy)return;pricingTouched=true;try{const m=decimalValue($('#target-margin').value);if($('#target-margin').value==='')throw Error('목표 마진을 입력해 주세요.');draft.price=Math.ceil(priceForMargin(draft,m));usage.track('target_applied');rememberTarget(draft.id,m);$('#product-form [name="price"]').value=draft.price;rememberDraft();updateResults();}catch(e){$('#form-error').textContent=e.message;}};
 $('#reset-draft').onclick=()=>{if(!canLeave())return;pricingTouched=false;draft=base?structuredClone(base):newDraft();rememberDraft();renderEditor();};updateResults();
}
function updateResults(){
 if(!draft||!$('#product-form'))return;
 document.querySelectorAll('#product-form input, #product-form button').forEach(control=>{control.disabled=busy;});
 $('#product-form').setAttribute('aria-busy',String(busy));
 const lossValid=Number.isFinite(draft.loss)&&draft.loss>=0&&draft.loss<100;
 $('#loss-summary-value').textContent=lossValid?'손실 '+num(draft.loss)+'%':'손실률 확인';
 if(!lossValid){$('#loss-editor').hidden=false;$('#edit-loss').setAttribute('aria-expanded','true');}
 $('#save-product').textContent=busy?'저장 중…':base?'변경 저장':'품목 저장';
 $('#loss-minus').disabled=busy||!Number.isFinite(draft.loss)||draft.loss<=0;
 $('#loss-plus').disabled=busy||!Number.isFinite(draft.loss)||draft.loss>=99.999;
 $('#draft-status').textContent=busy?'저장 중…':dirty()?'저장 전 미리보기':'저장된 값';$('#draft-status').classList.toggle('changed',!!dirty());
 $('#save-product').disabled=busy||!ready||!dirty();
 const invalidReading=updateReadings();$('#save-help').textContent=busy?'저장하는 중…':'계산은 즉시, 기록은 저장할 때.';
 try{if(invalidReading)throw Error('실측 손실률을 확인해 주세요.');const c=calculate({...draft,name:draft.name||'미리보기'});$('#adjusted').textContent=won(c.adjusted/10)+' / 100g';$('#margin-result').textContent=pct(c.margin);$('#kg-result').textContent=won(c.profitKg);$('#profit-result').textContent=profitDisplay(draft,c).value;$('#profit-label').textContent=profitDisplay(draft,c).label;$('#result-basis').textContent=draft.quantity>0?`손질 전 ${num(draft.quantity)}kg · 전량 판매 · 기타 비용 제외`:'중량 미입력 · 기타 비용 제외';$('.live-results').classList.toggle('negative',c.profitKg<0);$('#price-delta').textContent=base?`${draft.price-base.price>0?'+':''}${won(draft.price-base.price)} 변경`:'';
 $('#quantity-results').innerHTML=draft.quantity>0?`<div><span>판매 가능 중량</span><strong>${num(c.saleable)} kg</strong></div><div><span>예상 매출</span><strong>${won(c.revenue)}</strong></div><div class="total"><span>예상 이익</span><strong>${won(c.profit)}</strong></div>`:'<p class="muted">중량을 입력하면 전체 예상 이익이 보여요.</p>';
 $('#form-error').textContent='';
 }catch(e){const waiting=!base&&!pricingTouched&&draft.cost===0&&draft.price===0&&draft.loss===10&&draft.quantity===0;$('#adjusted').textContent='—';$('#margin-result').textContent='—';$('#kg-result').textContent='—';$('#profit-result').textContent='—';$('#result-basis').textContent=waiting?'원가와 판매가를 입력하면 계산해 드려요.':'입력값을 확인해 주세요.';$('#quantity-results').innerHTML=waiting?'':'<p class="muted">원가, 손실률, 판매가를 확인해 주세요.</p>';$('#price-delta').textContent='';$('#form-error').textContent=waiting?'':e.message;$('#save-product').disabled=true;}
}
function profitDisplay(p,c=calculate(p)){return {label:p.quantity>0?'전체 예상 이익':'판매 가능 1kg당 이익',value:won(p.quantity>0?c.profit:c.profitKg)};}
function renderEstimate(){
 const products=activeProducts(state),t=totals(products),included=products.filter(p=>p.quantity>0),missing=products.length-included.length;
 $('#estimate-view').innerHTML=`<div class="view-heading"><div><p class="eyebrow">저장한 중량을 기준으로</p><h2>다 팔았을 때의 수익</h2><p>각 품목의 마지막 저장값을 합산했어요.</p></div><span class="pill">${included.length}개 품목 계산</span></div><div class="summary-cards"><article><span>전체 예상 매출</span><strong>${won(t.revenue)}</strong></article><article class="featured"><span>전체 예상 이익</span><strong>${won(t.profit)}</strong><small>기타 비용 제외</small></article><article><span>전체 예상 마진</span><strong>${pct(t.margin)}</strong><small>전체 이익 ÷ 전체 매출</small></article></div>${missing?`<p class="estimate-hint">${missing}개 품목은 중량 미입력으로 합계에서 제외했어요. 품목에서 손질 전 중량을 입력해 주세요.</p>`:''}<div class="table-wrap"><table><thead><tr><th>품목</th><th>손질 전 중량</th><th>판매 가능 중량</th><th>예상 매출</th><th>예상 이익</th></tr></thead><tbody>${included.map(p=>{const c=calculate(p);return `<tr><td>${esc(p.name)}</td><td>${num(p.quantity)} kg</td><td>${num(c.saleable)} kg</td><td>${won(c.revenue)}</td><td>${won(c.profit)}</td></tr>`;}).join('')||'<tr><td colspan="5" class="empty-cell">품목에 중량을 저장하면 여기에 모아 보여드려요.</td></tr>'}</tbody></table></div><p class="assumption">같은 기간의 계획 중량을 입력해 주세요. · 전량 판매 기준</p>`;
}
const labels={name:'품목명',cost:'매입 원가 / kg',loss:'손실률',price:'판매가 / 100g',quantity:'손질 전 중량'};
const format=(k,v)=>k==='name'?v:k==='loss'?num(v)+'%':k==='quantity'?(v===0?'미입력':num(v)+' kg'):won(v);
function renderHistory(){
 const history=state.history.filter(h=>!(state.deletedProductIds??[]).includes(h.productId));
 $('#history-view').innerHTML=`<div class="view-heading"><div><p class="eyebrow">저장한 순간을 차곡차곡</p><h2>변경 기록</h2><p>저장 시점의 가격과 계산 조건을 보관해요.</p></div><span class="pill">${history.length}건</span></div><div class="timeline">${history.map(h=>`<article class="history-card"><div class="history-top"><span class="history-symbol">${h.before?'↺':'+'}</span><div><h3>${esc(h.after.name)}</h3><time datetime="${esc(h.at)}">${date(h.at)}</time></div><span class="history-type">${h.before?'값 변경':'첫 등록'}</span></div><div class="changes">${h.measurement?`<div><span>${h.measurement.targetId!==undefined?'실측 정정':'실측 손실률'}</span><strong>${h.measurement.rate===null?'삭제':pct(h.measurement.rate)}</strong></div>`:''}${Object.keys(labels).filter(k=>!h.before||h.before[k]!==h.after[k]).map(k=>`<div><span>${labels[k]}</span><strong>${h.before?`<del>${esc(format(k,h.before[k]))}</del> <span class="change-separator">›</span> `:''}${esc(format(k,h.after[k]))}</strong></div>`).join('')}</div><details><summary>저장 당시 계산 보기</summary><div class="snapshot">${Object.keys(labels).map(k=>`<div><span>${labels[k]}</span><b>${esc(format(k,h.after[k]))}</b></div>`).join('')}<div><span>예상 마진</span><b>${pct(calculate(h.after).margin)}</b></div><div><span>${profitDisplay(h.after).label}</span><b>${profitDisplay(h.after).value}</b></div></div><button class="secondary restore-version" data-event="${esc(h.id)}">이 값으로 다시 계산</button></details></article>`).join('')||'<div class="empty-history"><h3>아직 저장한 기록이 없어요.</h3><p>품목을 저장하면 변경 내역이 여기에 쌓여요.</p></div>'}</div>`;
 document.querySelectorAll('[data-event]').forEach(b=>b.onclick=()=>{if(!canLeave())return;usage.track('history_reused');const h=state.history.find(x=>x.id===b.dataset.event);base=state.products.find(x=>x.id===h.productId);draft=structuredClone(h.after);rememberDraft();showTab('products');renderList();renderEditor();notify('이전 값을 미리보기에 불러왔어요. 변경 저장을 눌러야 새 기록으로 남아요.');});
}
function showTab(tab){activeTab=tab;$('.page-heading').hidden=!!draft||state.products.length>0||tab!=='products';for(const t of ['products','estimate','history']){$('#'+t+'-view').hidden=t!==tab;document.querySelector(`[data-tab="${t}"]`).classList.toggle('active',t===tab);}if(tab==='estimate')renderEstimate();if(tab==='history')renderHistory();}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{if(b.dataset.tab==='history')usage.track('history_opened');if(b.dataset.tab==='estimate')usage.track('estimate_opened');showTab(b.dataset.tab);});
$('#search').oninput=renderList;$('#add-product').onclick=()=>selectProduct(null);
$('#load-samples').onclick=async()=>{if(!ready||busy||!canLeave())return;try{busy=true;let next=state;for(const p of [{name:'삼겹살 · 예시',cost:19000,loss:10,price:3000,quantity:100},{name:'목살 · 예시',cost:14000,loss:12,price:2600,quantity:40},{name:'앞다리 · 예시',cost:7500,loss:8,price:1500,quantity:60}])next=saveProduct(next,{...p,id:crypto.randomUUID()});await writeState(next,state.revision);state=next;base=state.products[0];draft=structuredClone(base);forgetDraft();renderList();renderEditor();notify('가상 예시 3개를 저장했어요. 숫자를 바꿔 보세요.');}catch(e){notify(e.message,true);}finally{busy=false;updateResults();}};
$('#backup-open').onclick=()=>$('#backup-dialog').showModal();$('#backup-close').onclick=()=>$('#backup-dialog').close();
$('#export-backup').onclick=()=>{if(!ready)return;const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`meat-notebook-${new Date().toISOString().slice(0,10)}.json`;a.click();usage.track('backup_export_requested');setTimeout(()=>URL.revokeObjectURL(url),1000);notify('백업 파일을 만들었어요. 다운로드한 파일을 안전한 곳에 보관해 주세요.');};
$('#import-file').onchange=async e=>{const f=e.target.files[0];$('#backup-error').textContent='';$('#import-preview').innerHTML='';if(!f)return;try{if(f.size>10*1024*1024)throw Error('10MB 이하의 백업 파일을 선택해 주세요.');const imported=validateBackup(JSON.parse(await f.text()));$('#import-preview').innerHTML=`<div class="import-box"><strong>${activeProducts(imported).length}개 품목 · 삭제한 품목 ${(imported.deletedProductIds??[]).length}개 · ${imported.history.length}개 기록</strong><p>복원하면 현재 장부 전체가 이 파일의 내용으로 바뀌고 작성 중인 수정은 사라집니다. 먼저 현재 장부를 백업해 주세요.</p><button id="confirm-import" class="primary">이 백업으로 교체</button></div>`;$('#confirm-import').onclick=async()=>{if(!ready||busy)return;busy=true;try{const next={...imported,revision:state.revision+1};await writeState(next,state.revision);state=next;draft=null;base=null;forgetDraft();renderList();renderEditor();showTab(activeTab);usage.track('backup_import_succeeded');$('#backup-dialog').close();$('#import-preview').innerHTML='';notify('백업을 복원했어요.');}catch(e){usage.track('backup_import_failed');$('#backup-error').textContent=e.message;}finally{busy=false;}};}catch(e){usage.track('backup_import_failed');$('#backup-error').textContent=e.message||'백업을 읽을 수 없어요.';}e.target.value='';};
window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue='';}});
try{state=await openStore();ready=true;try{const d=JSON.parse(sessionStorage.getItem('meat-draft-v1'));if(d?.draft){const current=state.products.find(p=>p.id===d.draft.id);if(!(state.deletedProductIds??[]).includes(d.draft.id)&&((!d.base&&!current)||(sameProduct(current,d.base)&&current.updatedAt===d.base.updatedAt))){draft=d.draft;base=d.base;notify('이 탭에서 작성 중이던 내용을 복구했어요.');}}}catch{}renderList();renderEditor();}catch(e){notify('이 브라우저의 저장소를 열 수 없어요. 기존 데이터를 지우지 말고 다른 탭을 닫거나 다시 시도해 주세요. '+e.message,true);$('#editor-panel').innerHTML='<div class="welcome"><h2>저장소 확인이 필요해요.</h2><p>데이터를 보호하기 위해 저장을 중단했어요.<br>페이지를 다시 열어 주세요.</p></div>';$('#add-product').disabled=true;$('#load-samples').disabled=true;}
