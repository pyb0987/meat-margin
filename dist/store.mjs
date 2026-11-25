import {emptyState,validateBackup} from './model.mjs';
let db;
export async function openStore(){
 db=await new Promise((resolve,reject)=>{const r=indexedDB.open('meat-margin-notebook',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('다른 탭을 닫은 후 다시 열어 주세요.'));});
 db.onversionchange=()=>db.close();
 return readState();
}
export function readState(){return new Promise((resolve,reject)=>{const t=db.transaction('state','readonly');const r=t.objectStore('state').get('main');r.onsuccess=()=>{try{resolve(r.result?validateBackup(r.result):emptyState());}catch(e){reject(e);}};r.onerror=()=>reject(r.error);});}
export function writeState(next,expectedRevision){return new Promise((resolve,reject)=>{
 validateBackup(next);const t=db.transaction('state','readwrite'),s=t.objectStore('state');let failure;
 const r=s.get('main');r.onsuccess=()=>{if((r.result?.revision??0)!==expectedRevision){failure=Error('다른 탭에서 변경되었어요. 현재 내용을 백업하거나 복사한 뒤 페이지를 새로 열어 주세요.');t.abort();return;}s.put(next,'main');};
 t.oncomplete=()=>resolve(next);t.onerror=()=>reject(t.error);t.onabort=()=>reject(failure??t.error??Error('저장하지 못했어요. 다시 시도해 주세요.'));
});}
