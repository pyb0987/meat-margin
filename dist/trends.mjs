import {activeProducts,calculate} from './model.mjs';

const day=86400000;
const seoulDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
function period(at,monthly){
 const d=new Date(seoulDate.format(new Date(at))+'T00:00:00Z');
 return monthly?d.getUTCFullYear()*12+d.getUTCMonth():d.getTime()/day-(d.getUTCDay()+6)%7;
}
function start(key,monthly){
 return monthly?new Date(Date.UTC(Math.floor(key/12),key%12,1)):new Date(key*day);
}

// History is newest first, so ties at the same instant keep the most recent save.
export function trendPages(history,id,monthly=false){
 const last=new Map();
 for(const h of history){
  if(h.productId!==id)continue;
  const key=period(h.at,monthly);
  if(!last.has(key)||Date.parse(h.at)>Date.parse(last.get(key).at))last.set(key,h);
 }
 const step=monthly?1:7;
 const keys=[...last.keys()].sort((a,b)=>b-a);
 const pages=[];
 // Skip empty windows while keeping the spacing within each chart uniform.
 for(const key of keys){
  if(pages.length&&key>=pages.at(-1)[0].key)continue;
  pages.push(Array.from({length:6},(_,i)=>{
   const k=key-(5-i)*step,d=start(k,monthly),h=last.get(k);
   const month=d.getUTCMonth()+1;
   const label=monthly?month+'월':month+'/'+d.getUTCDate();
   const end=monthly?null:start(k+6,false);
   const date=monthly?d.getUTCFullYear()+'년 '+label:
    d.getUTCFullYear()+'년 '+label+' – '+(end.getUTCMonth()+1)+'/'+end.getUTCDate();
   if(!h)return {key:k,label,date};
   const p=h.after;
   return {key:k,label,date,cost:p.cost/10,price:p.price,margin:calculate(p).margin,loss:p.loss};
  }));
 }
 return pages;
}

const fmt=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2});
function chart(rows,index,title,series,unit){
 const values=rows.flatMap(r=>series.map(([k])=>r[k])).filter(Number.isFinite);
 const low=Math.min(...values),high=Math.max(...values);
 const y=v=>high===low?40:70-60*(v-low)/(high-low);
 const x=i=>25+50*i;
 const line=([key],n)=>{
  let path='',dots='';
  rows.forEach((r,i)=>{
   if(r[key]===undefined)return;
   const a=x(i),b=y(r[key]);
   path+=(rows[i-1]?.[key]===undefined?'M':'L')+a+' '+b+' ';
   dots+=`<circle cx="${a}" cy="${b}" r="${i===index?5:3}" fill="currentColor"/>`;
  });
  return `<g class="series${n}"><path d="${path}" fill="none" stroke="currentColor" stroke-width="2.5" ${n?'stroke-dasharray="5 3"':''}/>${dots}</g>`;
 };
 return `<article class="trend-chart"><h3>${title}</h3>
 <div class="trend-values">${series.map(([key,label],n)=>`<div class="series${n}">${label}<strong>${fmt.format(rows[index][key])}${unit}</strong></div>`).join('')}</div>
 <svg viewBox="0 0 300 80" aria-hidden="true">
 <rect x="${50*index+5}" width="40" height="80" rx="7" fill="#e9f4ef"/>
 <path d="M0 10H300M0 40H300M0 70H300" stroke="#dde6e2"/>
 ${series.map(line).join('')}</svg>
 <div class="trend-dates">${rows.map((r,i)=>`<button data-point="${i}" aria-label="${r.date}${r.cost===undefined?' 기록 없음':''}" aria-pressed="${i===index}" ${r.cost===undefined?'disabled':''}>${r.label}</button>`).join('')}</div></article>`;
}

let productId,monthly=false;
export function renderTrends(root,state,preferred){
 const products=activeProducts(state);
 if(!products.length){
  root.innerHTML='<div class="empty-history"><h2>아직 기록이 없어요</h2><p>품목을 저장하면 가격과 마진 변화를 볼 수 있어요.</p></div>';
  return;
 }
 const selected=products.find(p=>p.id===preferred)??products.find(p=>p.id===productId)??products[0];
 productId=selected.id;
 root.innerHTML=`<div class="trend-filter"><select aria-label="통계 품목"></select>
 <div><button aria-pressed="${!monthly}">주별</button><button aria-pressed="${monthly}">월별</button></div></div>
 <div class="trend-range"><button aria-label="이전 기간">‹</button><strong aria-live="polite"></strong><button aria-label="다음 기간">›</button></div>
 <div class="trend-cards"></div><p class="trend-note"></p>`;
 const select=root.querySelector('select');
 products.forEach(p=>select.add(new Option(p.name,p.id,false,p.id===productId)));
 const [older,newer]=root.querySelectorAll('.trend-range button');
 const modes=root.querySelectorAll('.trend-filter button');
 const cards=root.querySelector('.trend-cards');
 let pages,page,index;
 function draw(){
  const rows=pages[page],row=rows[index];
  older.disabled=page===pages.length-1;
  newer.disabled=page===0;
  root.querySelector('.trend-range strong').textContent=row.date;
  cards.innerHTML=chart(rows,index,'가격 · 100g 기준',[['cost','매입 원가'],['price','판매가']],'원')+
   chart(rows,index,'마진과 손실',[['margin','예상 마진율'],['loss','적용 손실률']],'%');
  root.querySelector('.trend-note').textContent=(monthly?'월별':'주별')+' 마지막 저장값 기준 · 한국 시간';
 }
 function reset(){
  page=0;index=5;
  pages=trendPages(state.history,productId,monthly);
  modes.forEach((b,i)=>b.setAttribute('aria-pressed',String(Boolean(i)===monthly)));
  draw();
 }
 select.onchange=()=>{productId=select.value;reset();};
 modes.forEach((b,i)=>b.onclick=()=>{monthly=Boolean(i);reset();});
 older.onclick=()=>{page++;index=5;draw();};
 newer.onclick=()=>{page--;index=5;draw();};
 cards.onclick=e=>{
  const plot=e.target.closest('svg');
  if(plot){
   const rect=plot.getBoundingClientRect();
   const i=Math.floor((e.clientX-rect.left)*6/rect.width);
   if(pages[page][i]?.cost!==undefined){index=i;draw();}
   return;
  }
  const button=e.target.closest('[data-point]');
  if(!button||button.disabled)return;
  const chartIndex=[...cards.children].indexOf(button.closest('article'));
  index=Number(button.dataset.point);
  draw();
  cards.children[chartIndex].querySelector('[aria-pressed="true"]').focus({preventScroll:true});
 };
 reset();
}
