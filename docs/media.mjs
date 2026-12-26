import {attachmentKey,to64,from64} from "./core.mjs?v=1.4.0";
const DB="frecuencia107-media",STORE="attachments";
let database, volatile=false;
const memory=new Map();
/** Decrypted attachments live only in session memory when the vault is open. */
export function setVaultMedia(enabled){memory.clear();volatile=!!enabled}
export function clearVaultMedia(){memory.clear()}
function open(){
 if(!globalThis.indexedDB)throw Error("Este navegador no dispone de almacenamiento de archivos.");
 if(!database)database=new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB,1);
  request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>{database=null;reject(request.error||Error("No se pudo abrir la memoria de archivos."))};
  request.onblocked=()=>{database=null;reject(Error("Cierra otra pestaña de Frecuencia 107 para abrir los archivos."))};
 });
 return database;
}
async function transaction(mode,action){
 const db=await open();
 return new Promise((resolve,reject)=>{
  const t=db.transaction(STORE,mode),s=t.objectStore(STORE);let result;
  t.oncomplete=()=>resolve(result);t.onabort=()=>reject(t.error||Error("No hay espacio suficiente para guardar los archivos."));
  t.onerror=()=>{};
  try{result=action(s)}catch(e){try{t.abort()}catch{}reject(e)}
 });
}
export async function readMedia(entryId,id){
 if(volatile)return memory.get(attachmentKey(entryId,id))||null;
 const db=await open();return new Promise((resolve,reject)=>{
  const r=db.transaction(STORE,"readonly").objectStore(STORE).get(attachmentKey(entryId,id));
  r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);
 });
}
export function storeMedia(items){if(volatile){for(const x of items)memory.set(attachmentKey(x.entryId,x.id),x.blob);return Promise.resolve()}if(!items.length)return Promise.resolve();return transaction("readwrite",s=>{for(const x of items)s.put(x.blob,attachmentKey(x.entryId,x.id))})}
export function removeMedia(entryId,ids){if(volatile){for(const id of ids)memory.delete(attachmentKey(entryId,id));return Promise.resolve()}if(!ids.length)return Promise.resolve();return transaction("readwrite",s=>{for(const id of ids)s.delete(attachmentKey(entryId,id))})}
export async function backupMedia(entries){
 const files=[];
 for(const entry of entries)for(const m of entry.attachments||[]){
  const blob=await readMedia(entry.id,m.id);
  if(!blob||blob.size!==m.size)throw Error("No se encontró el archivo «"+m.name+"». Conserva tus datos y revisa ese recuerdo.");
  files.push({entryId:entry.id,id:m.id,data:to64(await blob.arrayBuffer())});
 }
 return files;
}
export async function importMedia(files,entries){
 const map=new Map(entries.flatMap(e=>(e.attachments||[]).map(a=>[attachmentKey(e.id,a.id),a])));
 const values=files.filter(f=>map.has(attachmentKey(f.entryId,f.id))).map(f=>({entryId:f.entryId,id:f.id,blob:new Blob([from64(f.data)],{type:map.get(attachmentKey(f.entryId,f.id)).type})}));
 return storeMedia(values);
}
