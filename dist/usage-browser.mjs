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
const SEEN_KEY='meat-usage-prompt-seen-v1';
const card=document.querySelector('#usage-card'),settings=document.querySelector('#usage-settings'),toggle=document.querySelector('#usage-consent'),status=document.querySelector('#usage-status');
let showPrompt=false;
try{
 const choice=storage.getItem(CONSENT_KEY);
 showPrompt=usage.isEnabled()&&choice!=='yes'&&choice!=='no'&&storage.getItem(SEEN_KEY)!=='yes';
 if(showPrompt)storage.setItem(SEEN_KEY,'yes');
}catch{showPrompt=false;}
function render(){
 card.hidden=!showPrompt;
 toggle.checked=usage.isOptedIn();toggle.disabled=!usage.isEnabled();
 status.textContent=!usage.isEnabled()?'사용 통계 연결을 준비 중이에요. 현재 전송하지 않습니다.':usage.isOptedIn()?'사용 통계 공유 중':'사용 통계 공유 꺼짐';
}
function choose(value){usage.setConsent(value);showPrompt=false;render();}
document.querySelector('#usage-allow').onclick=()=>choose(true);
document.querySelector('#usage-later').onclick=()=>choose(false);
document.querySelector('#usage-details').onclick=()=>{settings.open=true;settings.scrollIntoView({block:'nearest'});};
toggle.onchange=()=>choose(toggle.checked);
window.addEventListener('storage',e=>{if(e.key===CONSENT_KEY||e.key===SEEN_KEY||e.key===null){usage.syncConsent();showPrompt=false;render();}});
render();
