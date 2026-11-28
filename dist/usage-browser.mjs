import {usageConfig} from './usage-config.mjs';
import {configured,createUsage,posthogTransport,CONSENT_KEY} from './usage.mjs';
let storage;try{storage=window.localStorage;}catch{storage={getItem(){return null;},setItem(){throw Error('Unavailable');},removeItem(){}};}
export const usage=createUsage({enabled:configured(usageConfig,location.origin),storage,send:posthogTransport(usageConfig,(...args)=>fetch(...args)),foreground:document.visibilityState==='visible'&&document.hasFocus()});
const foreground=()=>usage.setForeground(document.visibilityState==='visible'&&document.hasFocus());
document.addEventListener('visibilitychange',foreground);
window.addEventListener('focus',foreground);window.addEventListener('blur',foreground);
window.addEventListener('pagehide',()=>usage.setForeground(false));window.addEventListener('pageshow',foreground);
for(const event of ['pointerdown','keydown','input','scroll'])document.addEventListener(event,()=>usage.activity(),{capture:true,passive:true});
setInterval(()=>usage.flush(),15_000);
const button=document.querySelector('#usage-open'),dialog=document.querySelector('#usage-dialog'),toggle=document.querySelector('#usage-consent'),status=document.querySelector('#usage-status');
function render(){toggle.checked=usage.isOptedIn();toggle.disabled=!usage.isEnabled();status.textContent=!usage.isEnabled()?'사용 통계 연결을 준비 중이에요. 현재 전송하지 않습니다.':usage.isOptedIn()?'사용 통계 공유 중':'사용 통계 공유 꺼짐';}
button.onclick=()=>{render();dialog.showModal();};
document.querySelector('#usage-close').onclick=()=>dialog.close();
toggle.onchange=()=>{usage.setConsent(toggle.checked);render();};
window.addEventListener('storage',e=>{if(e.key===CONSENT_KEY||e.key===null){usage.syncConsent();render();}});
render();
