import {calculate} from './model.mjs';
export const CONSENT_KEY='meat-usage-consent-v1', ID_KEY='meat-usage-id-v1';
const IDLE=60_000, SESSION_IDLE=30*60_000;
const fields={name:'name_changed',cost:'cost_changed',loss:'loss_changed',price:'price_changed',quantity:'quantity_changed'};
const flags=[...Object.values(fields),'calculated_margin_changed'];
// Raw product data never leaves this local comparison function.
export function savedChangeFlags(before,after){
 if(!before)return {};
 const result=Object.fromEntries(Object.entries(fields).map(([key,flag])=>[flag,before[key]!==after[key]]));
 // Compare display precision so floating-point noise is not a reported change.
 const margin=p=>Math.round(calculate(p).margin*100);
 result.calculated_margin_changed=margin(before)!==margin(after);
 return result;
}
const events=new Set(['session_started','session_observed','usage_time','editor_opened','product_created','product_saved','target_applied','history_opened','history_reused','estimate_opened','edit_discarded','save_failed','product_deleted','product_restored','backup_export_requested','backup_import_succeeded','backup_import_failed']);
function clean(event,props){
 const out={};
 if(event==='product_saved')for(const key of flags)if(typeof props[key]==='boolean')out[key]=props[key];
 return out;
}
export function configured(config,origin){
 return /^phc_[A-Za-z0-9]+$/.test(config.projectToken??'')&&['US','EU'].includes(config.region)&&Array.isArray(config.allowedOrigins)&&config.allowedOrigins.includes(origin);
}
export function posthogTransport(config,fetcher){
 const endpoint=`https://${config.region==='EU'?'eu':'us'}.i.posthog.com/i/v0/e/`;
 return payload=>fetcher(endpoint,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({api_key:config.projectToken,...payload})});
}
export function createUsage({enabled=false,storage,send,now=()=>performance.now(),timestamp=()=>new Date().toISOString(),uuid=()=>crypto.randomUUID(),foreground=true}){
 let opted=false,identity=null,session=null,last=now(),lastActivity=last,active=0,pending=0,editorStart=null;
 try{opted=enabled&&storage.getItem(CONSENT_KEY)==='yes';}catch{}
 function permitted(){try{return enabled&&opted&&storage.getItem(CONSENT_KEY)==='yes';}catch{return false;}}
 function clear(){session=null;identity=null;active=0;pending=0;editorStart=null;}
 function emit(event,props={}){
  if(!permitted()||!session)return;
  try{const payload={event:'meat_'+event,distinct_id:identity,timestamp:timestamp(),properties:{...clean(event,props),schema_version:1,usage_session_id:session.id,$process_person_profile:false,$geoip_disable:true}};
   if(event==='usage_time')payload.properties.active_seconds=pending/1000;
   if(event==='usage_time'||event==='session_observed'){payload.properties.session_elapsed_seconds=Math.min(SESSION_IDLE+lastActivity-session.start,now()-session.start)/1000;}
   if(['product_saved','product_created'].includes(event)&&editorStart!==null)payload.properties.editor_active_seconds=Math.max(0,active-editorStart)/1000;
   Promise.resolve(send(payload)).catch(()=>{});
  }catch{} // Analytics must never interrupt a business action.
 }
 function begin(t){
  if(!permitted()||!foreground)return false;
  try{identity=storage.getItem(ID_KEY);if(!/^[0-9a-f-]{36}$/i.test(identity??'')){identity=uuid();storage.setItem(ID_KEY,identity);}session={id:uuid(),start:t};last=t;lastActivity=t;active=0;pending=0;editorStart=null;emit('session_started');return true;}catch{clear();return false;}
 }
 function tick(){
  const t=now();if(!permitted()){clear();last=t;return;}
  if(session&&foreground){const delta=Math.max(0,Math.min(t,lastActivity+IDLE)-last);active+=delta;pending+=delta;}
  last=t;
 }
 function flush(){tick();if(session&&pending>0){emit('usage_time');pending=0;}}
 function activity(){
  tick();const t=now();if(!foreground||!permitted())return;
  if(!session||t-lastActivity>=SESSION_IDLE){flush();session=null;begin(t);}lastActivity=t;
 }
 function track(event,props={}){
  if(!events.has(event)||event==='usage_time'||event==='session_started'||event==='session_observed')return;
  activity();if(!session||!foreground)return;
  if(event==='editor_opened'||event==='history_reused')editorStart=active;
  emit(event,props);
  if(event==='product_saved'||event==='product_created')editorStart=active;
  if(event==='edit_discarded')editorStart=null;
 }
 function setForeground(value){flush();if(foreground&&!value)emit('session_observed');foreground=!!value;last=now();if(foreground)activity();}
 function setConsent(value){
  // Revocation sends nothing, clears identity, and abandons unsent time.
  opted=false;clear();
  try{storage.setItem(CONSENT_KEY,value&&enabled?'yes':'no');if(!value)storage.removeItem(ID_KEY);opted=!!value&&enabled;}catch{}
  if(opted)begin(now());return permitted();
 }
 function syncConsent(){let next=false;try{next=enabled&&storage.getItem(CONSENT_KEY)==='yes';}catch{}if(!next){opted=false;clear();}else if(!opted){opted=true;begin(now());}}
 if(opted)begin(now());
 return {track,flush,activity,setForeground,setConsent,syncConsent,isEnabled:()=>enabled,isOptedIn:permitted};
}
