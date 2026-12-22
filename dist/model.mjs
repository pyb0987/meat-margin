export const VERSION=1;
export const emptyState=()=>({version:VERSION,revision:0,products:[],history:[]});
export function validateProduct(p){
 if(!p || typeof p.id!=='string' || !p.id || typeof p.name!=='string'||!p.name.trim()||p.name.length>60)throw Error('품목명을 1~60자로 입력해 주세요.');
 for(const k of ['cost','loss','price','quantity']) if(typeof p[k]!=='number'||!Number.isFinite(p[k]))throw Error('모든 숫자를 올바르게 입력해 주세요.');
 if(p.cost<0||p.cost>1e9||p.price<=0||p.price>1e9)throw Error('원가는 0 이상, 판매가는 0보다 크게 입력해 주세요.');
 if(p.loss<0||p.loss>=100)throw Error('손실률은 0% 이상, 100% 미만이어야 해요.');
 if(p.quantity<0||p.quantity>1e6)throw Error('손질 전 중량은 0~1,000,000 kg으로 입력해 주세요.');
 return p;
}
export function calculate(p){
 validateProduct(p);
 const yieldRate=1-p.loss/100, adjusted=p.cost/yieldRate, saleable=p.quantity*yieldRate;
 const revenue=saleable*p.price*10,purchase=p.quantity*p.cost,profit=revenue-purchase;
 return {adjusted,saleable,revenue,purchase,profit,margin:(p.price*10-adjusted)/(p.price*10)*100,profitKg:p.price*10-adjusted};
}
export function priceForMargin(p,margin){
 if(!Number.isFinite(margin)||margin<0||margin>=100)throw Error('목표 마진은 0% 이상, 100% 미만이어야 해요.');
 return p.cost/(1-p.loss/100)/(1-margin/100)/10;
}
export function totals(products){
 const t=products.reduce((a,p)=>{const c=calculate(p); for(const k of ['revenue','purchase','profit','saleable'])a[k]+=c[k];return a;},{revenue:0,purchase:0,profit:0,saleable:0});
 return {...t,margin:t.revenue?t.profit/t.revenue*100:null};
}
const fields=['name','cost','loss','price','quantity'];
export const sameProduct=(a,b)=>!!a&&!!b&&fields.every(k=>a[k]===b[k]);
export const activeProducts=state=>state.products.filter(p=>!(state.deletedProductIds??[]).includes(p.id));
export function setProductDeleted(state,id,deleted){
 if(!state.products.some(p=>p.id===id))throw Error('품목을 찾을 수 없어요.');
 const ids=new Set(state.deletedProductIds??[]);
 if(ids.has(id)===deleted)return state;
 if(deleted)ids.add(id);else ids.delete(id);
 return {...state,revision:state.revision+1,deletedProductIds:[...ids]};
}
export function saveProduct(state,p,at=new Date().toISOString()){
 if((state.deletedProductIds??[]).includes(p.id))throw Error('삭제한 품목을 먼저 복원해 주세요.');
 validateProduct(p);const before=state.products.find(x=>x.id===p.id);
 const edit=p.lossEdit;
 if(edit){
  const readings=measurements(state,p.id);
  checkMeasurement(edit,new Map(readings.map(r=>[r.id,p.id])),p.id);
  p={...p,loss:averageLoss(readings,edit).rate??p.loss};
 }else if(sameProduct(before,p))return state;
 const after={id:p.id,name:p.name.trim(),cost:p.cost,loss:p.loss,price:p.price,quantity:p.quantity,updatedAt:at};
 return {...state,revision:state.revision+1,products:before?state.products.map(x=>x.id===p.id?after:x):[...state.products,after],history:[{id:crypto.randomUUID(),at,productId:p.id,before:before??null,after,...(edit?{measurement:{...(edit.targetId!==undefined?{targetId:edit.targetId}:{}),rate:edit.rate}}:{})},...state.history]};
}
export function validateBackup(s){
 if(!s||s.version!==VERSION||!Number.isSafeInteger(s.revision)||s.revision<0||!Array.isArray(s.products)||!Array.isArray(s.history)||s.products.length>10000||s.history.length>50000)throw Error('지원하지 않거나 손상된 백업 파일이에요.');
 const ids=new Set();for(const p of s.products){validateProduct(p);if(ids.has(p.id))throw Error('중복 품목이 있는 백업이에요.');ids.add(p.id);if(!Number.isFinite(Date.parse(p.updatedAt)))throw Error('백업 날짜가 올바르지 않아요.');}
 if(s.deletedProductIds!==undefined&&(!Array.isArray(s.deletedProductIds)||new Set(s.deletedProductIds).size!==s.deletedProductIds.length||s.deletedProductIds.some(id=>typeof id!=='string'||!ids.has(id))))throw Error('삭제한 품목 정보가 올바르지 않아요.');
 const events=new Set();for(const h of s.history){if(!h||typeof h.id!=='string'||events.has(h.id)||!ids.has(h.productId)||!Number.isFinite(Date.parse(h.at)))throw Error('변경 기록이 올바르지 않아요.');events.add(h.id);validateProduct(h.after);if(h.after.id!==h.productId)throw Error('기록의 품목이 일치하지 않아요.');if(h.before){validateProduct(h.before);if(h.before.id!==h.productId)throw Error('기록의 품목이 일치하지 않아요.');}}
 const measured=new Map();
 for(const h of [...s.history].reverse()){
  if(h.measurement===undefined)continue;
  checkMeasurement(h.measurement,measured,h.productId);
  if(h.measurement.targetId===undefined)measured.set(h.id,h.productId);
 }
 for(const p of s.products){const latest=s.history.find(h=>h.productId===p.id);if(!latest||!sameProduct(latest.after,p))throw Error('품목과 마지막 기록이 일치하지 않아요.');}
 return s;
}

// History is newest first. Corrections keep the original measurement's position.
export function measurements(state,productId){
 const changes=new Map(), readings=[];
 for(const h of state.history){
  if(h.productId!==productId || !h.measurement)continue;
  const {targetId,rate}=h.measurement;
  if(targetId!==undefined){
   if(!changes.has(targetId))changes.set(targetId,rate);
  }else{
   const value=changes.has(h.id)?changes.get(h.id):rate;
   if(value!==null)readings.push({id:h.id,at:h.at,rate:value});
  }
 }
 return readings;
}
export function averageLoss(readings,edit){
 let recent=readings;
 if(edit){
  recent=edit.targetId===undefined?[edit,...readings]:
   readings.flatMap(r=>r.id!==edit.targetId?[r]:edit.rate===null?[]:[edit]);
 }
 recent=recent.slice(0,5);
 return {count:recent.length,rate:recent.length?recent.reduce((sum,r)=>sum+r.rate,0)/recent.length:null};
}
function checkMeasurement(edit,ids,productId){
 if(!edit||typeof edit!=='object'||Array.isArray(edit))throw Error('실측 기록을 확인해 주세요.');
 const {targetId,rate}=edit;
 if(targetId!==undefined){
  if(ids.get(targetId)!==productId)throw Error('수정할 실측 기록을 찾을 수 없어요.');
  if(rate===null){ids.delete(targetId);return;}
 }
 if(!Number.isFinite(rate)||rate<0||rate>=100)throw Error('실측 손실률은 0% 이상, 100% 미만으로 입력해 주세요.');
}
