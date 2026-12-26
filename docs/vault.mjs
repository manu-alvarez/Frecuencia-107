import {sealManifest,openManifest,deriveFileKey,hashBytes,validId} from './library-core.mjs?v=1.4.0';
import { backup, validateBackup, encryptBackup, decryptBackup, to64, parseDate } from './core.mjs?v=1.4.0';

// Browser-side encrypted vault. The server sees a derived bearer, ciphertext,
// hashes and revision metadata; never receives the phrase or snapshot plaintext.
const AUTH_ITERATIONS=600000, CHUNK_BYTES=262144, MAX_BYTES=67108864;
const hexPattern=/^[a-f0-9]{64}$/, saltPattern=/^[A-Za-z0-9_-]{22}$/, codePattern=/^[A-Za-z0-9_-]{43}$/;
const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const enc=new TextEncoder();
const b64url=bytes=>to64(bytes).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
function requireCrypto(){if(!globalThis.crypto?.subtle||!crypto.randomUUID)throw Error('La bóveda necesita un navegador moderno y HTTPS.');}
export async function deriveVaultToken(phrase,salt){
 requireCrypto();if(typeof phrase!=='string'||phrase.length<8||phrase.length>4096||!saltPattern.test(salt))throw Error('Frase o configuración de acceso inválida.');
 const key=await crypto.subtle.importKey('raw',enc.encode(phrase),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode('Frecuencia107-auth-v1:'+salt),iterations:AUTH_ITERATIONS},key,256));
}
export const sha256=async text=>{requireCrypto();return hex(await crypto.subtle.digest('SHA-256',typeof text==='string'?enc.encode(text):text))};
export const authSalt=()=>{requireCrypto();return b64url(crypto.getRandomValues(new Uint8Array(16)))};
function integer(x,min,max){return Number.isSafeInteger(x)&&x>=min&&x<=max;}
function descriptor(x,revision,maxBytes,chunkSize){
 if(x===null)return null;
 if(!x||!uuidPattern.test(x.id)||!integer(x.revision,1,revision)||!integer(x.bytes,1,maxBytes)||x.chunks!==Math.ceil(x.bytes/chunkSize)||!hexPattern.test(x.sha256))throw Error('El servidor devolvió una revisión inválida.');
 return {id:x.id,revision:x.revision,bytes:x.bytes,chunks:x.chunks,sha256:x.sha256};
}
export function validateHead(raw,maxBytes=MAX_BYTES,chunkSize=CHUNK_BYTES){
 if(!raw||!integer(raw.revision,0,Number.MAX_SAFE_INTEGER))throw Error('El servidor devolvió una versión inválida.');
 const current=descriptor(raw.current,raw.revision,maxBytes,chunkSize),previous=descriptor(raw.previous,raw.revision,maxBytes,chunkSize);
 if((raw.revision===0&&current!==null)||(raw.revision>0&&(!current||current.revision!==raw.revision))||(previous&&(!current||previous.revision>=current.revision)))throw Error('El estado de la bóveda no es coherente.');
 const icloudBackup=['saved','pending','disabled','not_uploaded','conflict'].includes(raw.icloudBackup)?raw.icloudBackup:null;const defaultProfileBirth=raw.revision===0&&typeof raw.defaultProfileBirth==='string'&&parseDate(raw.defaultProfileBirth)?raw.defaultProfileBirth:null;return {revision:raw.revision,current,previous,updatedAt:raw.updatedAt,icloudBackup,...(defaultProfileBirth?{defaultProfileBirth}:{})};
}
export function validateVaultOrigin(value){
 const raw=String(value||'').trim();if(!raw||/[\u0000-\u0020]/.test(raw))throw Error('Introduce únicamente el origen HTTPS de tu Mac.');const u=new URL(raw);const p=u.pathname.replace(/\/$/,'');if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!['','/frecuencia-107'].includes(p)||raw.replace(/\/$/,'')!==u.origin+p)throw Error('Usa el origen HTTPS o su ruta /frecuencia-107, sin parámetros ni credenciales.');return u.origin+p;
}
function canonicalEndpoint(value){
 if(!value)return null;const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('La bóveda exige un endpoint HTTPS configurado.');
 const p=u.pathname.replace(/\/+$/,'');u.pathname=p.endsWith('/v1')?p:p+'/v1';return u.href.replace(/\/+$/,'');
}
function apiError(status){
 const e=Error(status===409?'Hay una revisión más reciente. No se ha sobrescrito.':status===401||status===403?'No se ha podido abrir la bóveda. Revisa las credenciales.':status===429?'Demasiados intentos. Espera antes de probar otra vez.':status===413?'La copia cifrada supera la capacidad admitida.':status===404?'No se encuentra la bóveda o esa revisión.':status>=500?'El servidor no está disponible. Conserva una copia cifrada.':'No se ha completado la operación de bóveda.');e.status=status;return e;
}
const json=value=>({body:JSON.stringify(value),headers:{'Content-Type':'application/json'}});
export function createVaultApi(endpoint,{fetchImpl=globalThis.fetch,signal}={}){
 const base=canonicalEndpoint(endpoint);if(!base)throw Error('El servidor de custodia no está configurado.');
 let limits={maxBytes:MAX_BYTES,chunkSize:CHUNK_BYTES};
 async function request(path,{method='GET',token,headers={},body}={}){
  if(token&&!hexPattern.test(token))throw Error('Credencial de sesión inválida.');
  const ctl=new AbortController(),abort=()=>ctl.abort();if(signal?.aborted)throw Error('Sesión cerrada.');signal?.addEventListener('abort',abort,{once:true});
  const timeout=setTimeout(abort,30000);
  try{
   const response=await fetchImpl(base+path,{method,headers:{...headers,...(token?{Authorization:'Bearer '+token}:{})},body,signal:ctl.signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
   if(!response.ok)throw apiError(response.status);return response;
  }catch(e){if(e.status)throw e;throw Error('La comunicación con la bóveda se ha interrumpido. Comprueba tu conexión a Internet. Puedes recuperar la copia cifrada de este dispositivo.');}finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort)}
 }
 async function readJSON(path,options){const res=await request(path,options);try{return await res.json()}catch{throw Error('Respuesta inesperada del servidor de custodia.')}}
 const head=async token=>validateHead(await readJSON('/head',{token}),limits.maxBytes,limits.chunkSize);
 return {
  async libraryHead(token){const h=await readJSON('/library',{token});if(!h||!Number.isSafeInteger(h.revision)||h.revision<0||(h.manifest!==null&&(!h.manifest||!Number.isSafeInteger(h.manifest.bytes)||h.manifest.bytes<1||!hexPattern.test(h.manifest.sha256))))throw Error('Catálogo del servidor inválido.');return h;},
  async libraryManifest(token,head){if(!head.manifest)return null;const res=await request('/library/manifest',{token}),bytes=new Uint8Array(await res.arrayBuffer());if(bytes.length!==head.manifest.bytes||await hashBytes(bytes)!==head.manifest.sha256)throw Error('Catálogo incompleto o modificado.');return bytes;},
  async libraryWrite(token,bytes,revision){return readJSON('/library/manifest',{method:'PUT',token,headers:{'Content-Type':'application/octet-stream','X-Expected-Revision':String(revision),'X-Content-SHA256':await hashBytes(bytes)},body:bytes});},
  async libraryGet(token,id,index,hash){validId(id);if(!integer(index,0,Number.MAX_SAFE_INTEGER)||!hexPattern.test(hash))throw Error('Fragmento inválido.');const res=await request('/library/objects/'+id+'/'+index,{token}),bytes=new Uint8Array(await res.arrayBuffer());if(await hashBytes(bytes)!==hash||res.headers.get('X-Content-SHA256')!==hash)throw Error('Fragmento alterado o incompleto.');return bytes;},
  async libraryPut(token,id,index,bytes,hash){validId(id);if(!integer(index,0,Number.MAX_SAFE_INTEGER)||!hexPattern.test(hash))throw Error('Fragmento inválido.');const out=await readJSON('/library/objects/'+id+'/'+index,{method:'PUT',token,headers:{'Content-Type':'application/octet-stream','X-Content-SHA256':hash},body:bytes});if(out?.ok!==true||out.sha256!==hash||out.bytes!==bytes.length)throw Error('Drive no confirmó el fragmento.');},
  async libraryBackup(token,id,index){validId(id);const out=await readJSON('/library/objects/'+id+'/'+index+'/backup',{method:'PUT',token});if(!out?.ok||!['saved','pending'].includes(out.icloudBackup))throw Error('El servidor no pudo poner el respaldo en cola. El archivo sigue en Drive.');return out;},
  async listPersonalAudio(token){const x=await readJSON('/personal-audio',{token});if(!x||!Array.isArray(x.tracks))throw Error('Biblioteca personal inválida.');return x.tracks.map(t=>{if(!t||typeof t.id!=='string'||!/^[a-z0-9-]{1,80}$/.test(t.id)||typeof t.title!=='string'||typeof t.artist!=='string'||!Number.isSafeInteger(t.bytes)||t.bytes<1||t.mime!=='audio/mpeg')throw Error('Pista personal inválida.');return {id:t.id,title:t.title,artist:t.artist,durationSeconds:t.durationSeconds,bytes:t.bytes,mime:t.mime}});},
  async readPersonalAudio(token,track){if(!track||!/^[a-z0-9-]{1,80}$/.test(track.id)||!Number.isSafeInteger(track.bytes)||track.bytes<1||track.mime!=='audio/mpeg')throw Error('Pista personal inválida.');const response=await request('/personal-audio/'+track.id,{token});if(!(response.headers.get('Content-Type')||'').toLowerCase().startsWith('audio/mpeg'))throw Error('El archivo privado no es audio compatible.');const blob=await response.blob();if(blob.size!==track.bytes)throw Error('Archivo personal incompleto.');return blob;},
  async status(){const x=await readJSON('/status');if(!x||typeof x.activated!=='boolean'||x.iterations!==AUTH_ITERATIONS||!integer(x.authVersion,x.activated?1:0,x.activated?Number.MAX_SAFE_INTEGER:0)||x.chunkSize!==CHUNK_BYTES||x.maxBytes!==MAX_BYTES||(x.activated?!saltPattern.test(x.authSalt):x.authSalt!==null))throw Error('Configuración de custodia no compatible.');limits={maxBytes:x.maxBytes,chunkSize:x.chunkSize};return x;},
  async activate(activationCode,salt,token){if(!codePattern.test(activationCode)||!saltPattern.test(salt)||!hexPattern.test(token))throw Error('Código de activación o frase inválidos.');const x=await readJSON('/activate',{method:'POST',...json({activationCode,authSalt:salt,authToken:token})});if(x?.ok!==true)throw Error('No se confirmó la activación.');},
  head,
  async readEnvelope(token,snapshot){const d=descriptor(snapshot,snapshot.revision,limits.maxBytes,limits.chunkSize);const chunks=[];
   for(let index=0;index<d.chunks;index++){
    const r=await request('/snapshots/'+d.id+'/'+index,{token});const expected=index===d.chunks-1?d.bytes-index*limits.chunkSize:limits.chunkSize;
    if(r.headers.get('content-length')&&Number(r.headers.get('content-length'))!==expected)throw Error('Tamaño de fragmento incorrecto.');
    const bytes=await r.arrayBuffer(),hash=r.headers.get('X-Chunk-SHA256');if(bytes.byteLength!==expected||!hash||!hexPattern.test(hash)||await sha256(bytes)!==hash)throw Error('Fragmento cifrado incompleto o alterado.');
    let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{throw Error('Formato del fragmento inválido.');}if(!/^[\x20-\x7e]*$/.test(t))throw Error('El fragmento no contiene el sobre cifrado previsto.');chunks.push(t);
   }
   const content=chunks.join('');if(content.length!==d.bytes||await sha256(content)!==d.sha256)throw Error('No coincide la huella de la copia cifrada.');
   try{const x=JSON.parse(content);if(x.format!=='frecuencia107-encrypted'||x.version!==1)throw Error();return x}catch{throw Error('El sobre cifrado no tiene formato compatible.');}
  },
  async putEnvelope(token,envelope,expectedRevision){
   if(!integer(expectedRevision,0,Number.MAX_SAFE_INTEGER)||envelope?.format!=='frecuencia107-encrypted'||envelope.version!==1||typeof envelope.ciphertext!=='string')throw Error('Copia cifrada inválida.');
   const text=JSON.stringify(envelope),bytes=enc.encode(text).byteLength;if(bytes!==text.length||!bytes||bytes>limits.maxBytes||!/^[\x20-\x7e]+$/.test(text))throw Error('La copia cifrada supera la capacidad o no tiene formato compatible.');
   const id=crypto.randomUUID(),chunks=Math.ceil(bytes/limits.chunkSize),digest=await sha256(text);let staged=false;
   try{
    const begin=await readJSON('/uploads',{method:'POST',token,...json({id,expectedRevision,bytes,chunks,sha256:digest})});if(begin?.ok!==true||begin.id!==id)throw Error('No se confirmó la preparación de la copia.');staged=true;
    for(let i=0;i<chunks;i++){const chunk=text.slice(i*limits.chunkSize,(i+1)*limits.chunkSize);const out=await readJSON('/uploads/'+id+'/'+i,{method:'PUT',token,headers:{'Content-Type':'text/plain','X-Chunk-SHA256':await sha256(chunk)},body:chunk});if(out?.ok!==true)throw Error('No se confirmó el fragmento cifrado.');}
    const result=validateHead(await readJSON('/uploads/'+id+'/commit',{method:'POST',token}),limits.maxBytes,limits.chunkSize);
    if(result.revision!==expectedRevision+1||result.current?.id!==id||result.current?.sha256!==digest||result.current?.bytes!==bytes)throw Error('No se pudo verificar la revisión publicada.');staged=false;return result;
   }catch(e){if(staged)try{await request('/uploads/'+id,{method:'DELETE',token})}catch{}throw e;}
  }
 };
}
// Cache indexed by the configured endpoint, within this browser origin. Only the
// AES-GCM envelope (with necessary salt/IV) and its verified revision are kept.
function validCached(value){
 if(!value||!integer(value.revision,1,Number.MAX_SAFE_INTEGER)||value.envelope?.format!=='frecuencia107-encrypted'||value.envelope.version!==1||typeof value.envelope.salt!=='string'||typeof value.envelope.iv!=='string'||typeof value.envelope.ciphertext!=='string'||value.envelope.ciphertext.length>MAX_BYTES)throw Error('La copia cifrada del dispositivo no es válida.');
 return {revision:value.revision,envelope:{format:value.envelope.format,version:value.envelope.version,salt:value.envelope.salt,iv:value.envelope.iv,ciphertext:value.envelope.ciphertext}};
}
export function createVaultCache(endpoint,{indexedDBImpl=globalThis.indexedDB}={}){
 const key=canonicalEndpoint(endpoint)||'unconfigured';
 let dbPromise=null;
 function open(){if(!indexedDBImpl)throw Error('Este navegador no dispone de almacenamiento de la copia cifrada.');if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const r=indexedDBImpl.open('frecuencia107-vault-cache',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('encryptedSnapshots'))r.result.createObjectStore('encryptedSnapshots')};r.onsuccess=()=>resolve(r.result);r.onerror=()=>{dbPromise=null;reject(Error('No se pudo abrir la memoria cifrada del dispositivo.'))};r.onblocked=()=>{dbPromise=null;reject(Error('Otra pestaña está bloqueando la memoria cifrada.'))};
 });return dbPromise;}
 return {
  async get(){const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction('encryptedSnapshots','readonly').objectStore('encryptedSnapshots').get(key);r.onsuccess=()=>{try{resolve(r.result?validCached(r.result):null)}catch(e){reject(e)}};r.onerror=()=>reject(Error('No se pudo leer la copia cifrada.'));});},
  async put(revision,envelope){const record=validCached({revision,envelope}),db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('encryptedSnapshots','readwrite'),store=tx.objectStore('encryptedSnapshots'),r=store.get(key);let updated=false;tx.oncomplete=()=>resolve(updated);tx.onabort=()=>reject(Error('No hay espacio o permiso para guardar la copia cifrada.'));tx.onerror=()=>{};r.onsuccess=()=>{try{if(!r.result||!integer(r.result.revision,1,Number.MAX_SAFE_INTEGER)||record.revision>=r.result.revision){store.put(record,key);updated=true}}catch{tx.abort()}};r.onerror=()=>{try{tx.abort()}catch{}};});},
  close(){if(dbPromise)void dbPromise.then(db=>db.close()).catch(()=>{});dbPromise=null;}
 };
}

// Raw portable backup v2. Normalise only after validation, including all files.
export function rawSnapshot(raw){const v=validateBackup(raw);return backup(v.entries,v.anchor,v.files||[],v.profileBirth);}
export function initialVaultSnapshot(raw,head){const value=rawSnapshot(raw);return head?.revision===0&&!value.profileBirth&&parseDate(head.defaultProfileBirth)?rawSnapshot({...value,profileBirth:head.defaultProfileBirth}):value;}
export const emptySnapshot=()=>backup([], '', []);
async function decryptedRaw(envelope,phrase){const v=await decryptBackup(envelope,phrase);return backup(v.entries,v.anchor,v.files||[],v.profileBirth);}
// An explicit merge preserves divergent versions instead of last-write-wins.
// This also preserves deletions as older surviving copies: the user must review.
export function mergeVaultSnapshots(localRaw,remoteRaw){
 const local=rawSnapshot(localRaw),remote=rawSnapshot(remoteRaw),entries=[...remote.entries],files=[...remote.files];
 const ids=new Map(entries.map(e=>[e.id,e])),lf=new Map(local.files.map(f=>[f.entryId+'/'+f.id,f])),rf=new Map(remote.files.map(f=>[f.entryId+'/'+f.id,f]));
 function add(e){entries.push(e);ids.set(e.id,e);}
 function restoredEntry(title,text){const now=new Date().toISOString();add({id:crypto.randomUUID(),date:now.slice(0,10),title,text,category:'recuerdo',tags:['custodia'],favorite:false,created:now,updated:now});}
 for(const source of local.entries){let e=source,previous=ids.get(source.id);if(previous){const same=JSON.stringify(previous)===JSON.stringify(source)&&(source.attachments||[]).every(a=>rf.get(source.id+'/'+a.id)?.data===lf.get(source.id+'/'+a.id)?.data);if(same)continue;e={...source,id:crypto.randomUUID(),title:(source.title+' (copia local)').slice(0,160)};}
  add(e);for(const a of source.attachments||[]){const f=lf.get(source.id+'/'+a.id);if(!f)throw Error('Falta un adjunto de la copia local.');files.push({entryId:e.id,id:a.id,data:f.data});}
 }
 if(local.anchor&&remote.anchor&&local.anchor!==remote.anchor)restoredEntry('Ancla de la copia local',local.anchor);
 if(local.profileBirth&&remote.profileBirth&&local.profileBirth!==remote.profileBirth)restoredEntry('Perfil anterior de la copia local','Fecha de nacimiento de esta copia: '+local.profileBirth);
 return rawSnapshot(backup(entries,remote.anchor||local.anchor,files,remote.profileBirth||local.profileBirth));
}

// UI controller: app provides volatile storage when onUnlock fires; callbacks
// must not persist plaintext while unlocked. No secrets in URL, storage or logs.
export function mountVault(root,{endpoint='',allowEndpointInput=false,exportSnapshot,loadSnapshot,onLock,onUnlock,onOfflineRead,mergeSnapshots=mergeVaultSnapshots,fetchImpl=globalThis.fetch,debounceMs=1400,autoConnect=true}={}){
 if(!root||typeof exportSnapshot!=='function'||typeof loadSnapshot!=='function')throw Error('Faltan los callbacks de custodia.');
 let api=null,server=null,phrase='',token='',head=null,session=null,active=false,busy=false,dirty=false,conflict=false,suspended=false,changeNumber=0,timer=null,destroyed=false,stage='closed';
 let statusText='Conserva este espacio en tu dispositivo o abre tu bóveda privada.',configured=false,cache=null;
 let offlineDialog=null,currentEndpoint=endpoint;const endpointKey='frecuencia107.vault.endpoint';
 if(allowEndpointInput&&!currentEndpoint){try{const saved=localStorage.getItem(endpointKey);if(saved)currentEndpoint=validateVaultOrigin(saved)}catch{}}
 try{configured=!!canonicalEndpoint(currentEndpoint);if(configured)cache=createVaultCache(currentEndpoint);}catch{statusText='El endpoint de custodia no está configurado correctamente.';}
 const make=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a};
 const title=make('h2','', 'Bóveda de custodia');const intro=make('p','muted','Guarda tu universo cifrado entre dispositivos. La clave y la sesión viven solo en esta pestaña. No se envían textos ni archivos sin cifrar.');
 const stateLine=make('p','vault-status',statusText);stateLine.setAttribute('role','status');stateLine.setAttribute('aria-live','polite');
 const cacheLine=make('p','muted fineprint','La última revisión verificada se conserva cifrada en este navegador si hay espacio.');cacheLine.setAttribute('role','status');
 const direct=make('div','vault-direct');
 const form=make('form','vault-form'),actions=make('div','wrap-actions vault-actions'),warning=make('p','muted fineprint','La bóveda no es una copia automática del almacenamiento local anterior. No cierres la pestaña con cambios sin sincronizar: guarda una copia cifrada si no hay conexión. Si olvidas tu frase, no podremos recuperar su contenido.');
 const btn=(label,fn,cls='button ghost small')=>{const b=make('button',cls,label);b.type='button';b.addEventListener('click',()=>void fn());return b};
 const field=(label,type,autocomplete)=>{const w=make('label','vault-field'),p=make('span','',label),i=make('input','');i.type=type;if(autocomplete)i.autocomplete=autocomplete;i.required=true;w.append(p,i);return [w,i]};
 const run=async fn=>{if(busy||destroyed)return;busy=true;renderActions();try{await fn()}catch(e){if(e.status===409){conflict=true;dirty=true;}setStatus(e.message||'La operación no se ha completado. Conserva tu copia.')}finally{busy=false;renderActions();if(active&&dirty&&!conflict&&!suspended)schedule()}};
 const backupStatus=h=>h?.icloudBackup==='saved'?' Copia iCloud guardada.':h?.icloudBackup==='pending'?' Copia iCloud pendiente.':h?.icloudBackup==='conflict'?' Copia iCloud pendiente de revisión.':'';
 const setStatus=(text,kind='')=>{statusText=text;stateLine.textContent=text;stateLine.dataset.kind=kind};
 async function keepCache(h,envelope){if(!cache||!h.current)return;try{const updated=await cache.put(h.revision,envelope);cacheLine.textContent=updated?`Copia cifrada guardada en este dispositivo · revisión ${h.revision}.`:'Este dispositivo ya conserva una revisión posterior.';}catch{cacheLine.textContent='La revisión está sincronizada, pero este navegador no pudo guardar la copia cifrada. Descárgala manualmente.';}}
 async function getCached(){if(!cache)throw Error('La copia cifrada de este dispositivo no está configurada.');const cached=await cache.get();if(!cached)throw Error('Este dispositivo todavía no conserva ninguna revisión verificada.');return cached;}
 async function recoverCache(){const cached=await getCached();writeFile(cached.envelope,'dispositivo-r'+cached.revision);setStatus(`Copia cifrada del dispositivo, revisión ${cached.revision}, preparada para descargar.`);}
 async function readCache(){const cached=await getCached();if(offlineDialog)offlineDialog.close();const dialog=make('dialog','vault-offline-dialog'),h=make('h3','','Copia del dispositivo · solo lectura'),info=make('p','muted',`Revisión ${cached.revision}. Puede estar desactualizada respecto a Drive. No se conectará al servidor.`),f=make('form','vault-form'),[w,input]=field('Frase de acceso','password','off'),open=make('button','button primary','Descifrar para leer'),close=btn('Cerrar y retirar contenido',()=>dialog.close()),result=make('div','vault-offline-result');open.type='submit';f.append(w,open);dialog.append(h,info,f,result,close);root.append(dialog);offlineDialog=dialog;let offlineCleanup=null;dialog.addEventListener('close',()=>{offlineCleanup?.();offlineCleanup=null;input.value='';result.replaceChildren();dialog.replaceChildren();dialog.remove();if(offlineDialog===dialog)offlineDialog=null;},{once:true});
  f.addEventListener('submit',async e=>{e.preventDefault();if(open.disabled)return;let pw=input.value;input.value='';open.disabled=true;result.replaceChildren();try{const raw=await decryptedRaw(cached.envelope,pw);if(!dialog.open)return;f.replaceChildren();result.append(make('p','vault-cache-notice','Lectura temporal de la copia cifrada. Puedes consultar los textos; para conservar los adjuntos descarga el archivo cifrado completo.'));if(raw.anchor)result.append(make('h4','','Ancla'),make('p','vault-note',raw.anchor));const list=make('div','vault-offline-list');for(const entry of raw.entries){const d=make('details',''),summary=make('summary','',`${entry.date} · ${entry.title}`);d.append(summary,make('p','vault-note',entry.text));if(entry.attachments?.length)d.append(make('p','muted',`${entry.attachments.length} archivo(s) incluidos en la copia cifrada.`));list.append(d)}result.append(list);if(!raw.entries.length)result.append(make('p','','No hay recuerdos guardados en esta revisión.'));if(onOfflineRead){try{const cleanup=await onOfflineRead(result,pw,()=>dialog.open);if(dialog.open)offlineCleanup=cleanup;else cleanup?.()}catch{if(dialog.open)result.append(make('p','muted','No se pudo descifrar la Biblioteca guardada.'))}}}catch{if(dialog.open)result.append(make('p','','Frase incorrecta o copia dañada.'))}finally{pw='';open.disabled=false;}});dialog.showModal();}

 function resetSession(){clearTimeout(timer);timer=null;session?.abort();session=null;api=null;server=null;phrase='';token='';head=null;stage='closed';active=false;dirty=false;conflict=false;suspended=false;changeNumber=0;}
 function schedule(){clearTimeout(timer);timer=null;if(active&&dirty&&!busy&&!conflict&&!suspended&&!destroyed)timer=setTimeout(()=>void run(sync),debounceMs)}
 function notifyChange(){if(!active||destroyed||stage!=='open')return;dirty=true;changeNumber++;suspended=false;setStatus(conflict?'Conflicto de revisiones. Tus cambios siguen aquí.':'Cambios en memoria. Cifrando y sincronizando…');renderActions();schedule();}
 function writeFile(envelope,label){const blob=new Blob([JSON.stringify(envelope)],{type:'application/json'}),url=URL.createObjectURL(blob),a=make('a','');a.href=url;a.download='Frecuencia107-'+label+'-cifrada.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
 async function downloadLocal(){const current=rawSnapshot(await exportSnapshot());writeFile(await encryptBackup(current,phrase),'local');setStatus('Copia cifrada local preparada para descargar.');}
 async function downloadRemote(){const h=await api.head(token);if(!h.current)throw Error('No hay copia remota todavía.');const envelope=await api.readEnvelope(token,h.current);await decryptedRaw(envelope,phrase);await keepCache(h,envelope);writeFile(envelope,'remota-r'+h.revision);setStatus('Copia remota verificada y preparada para descargar.');}
 async function downloadPrevious(){const h=await api.head(token);if(!h.previous)throw Error('No hay revisión anterior conservada.');const envelope=await api.readEnvelope(token,h.previous);await decryptedRaw(envelope,phrase);writeFile(envelope,'anterior-r'+h.previous.revision);setStatus('Revisión anterior verificada y preparada para descargar.');}
 async function openWith(snapshot,h,{needsUpload=false}={}){
  try{await onUnlock?.({revision:h.revision});active=true;stage='opening';await loadSnapshot(needsUpload?initialVaultSnapshot(snapshot,h):rawSnapshot(snapshot),{mode:'replace',source:'vault'});head=h;stage='open';dirty=needsUpload;conflict=false;suspended=false;changeNumber=needsUpload?1:0;setStatus(needsUpload?'Datos preparados en memoria; falta publicar la primera copia cifrada.':`Bóveda abierta · revisión ${head.revision} verificada.`+backupStatus(head),'ok');renderForm();}
  catch(e){try{await onLock?.()}finally{resetSession();renderForm()}throw e;}
 }
 async function sync(){if(!active||!dirty)return;if(conflict){setStatus('Hay una revisión remota más reciente. Descarga o combina las copias antes de continuar.','warn');return;}clearTimeout(timer);timer=null;
  const seq=changeNumber;setStatus('Cifrando y enviando los cambios…');try{
   const raw=rawSnapshot(await exportSnapshot()),envelope=await encryptBackup(raw,phrase);const result=await api.putEnvelope(token,envelope,head.revision);head=result;await keepCache(head,envelope);dirty=changeNumber!==seq;suspended=false;setStatus(dirty?'Una revisión sincronizada; quedan cambios siguientes.':`Sincronizado y verificado en Drive · revisión ${head.revision}.`+backupStatus(head),'ok');
  }catch(e){dirty=true;suspended=true;if(e.status===409){conflict=true;setStatus('Conflicto: no se ha sobrescrito la versión remota. Descarga o combina las copias.','warn');return;}throw e;}
 }
 async function refresh(){if(dirty){setStatus('Primero sincroniza o descarga los cambios locales.');return;}const seq=changeNumber,h=await api.head(token);if(h.revision===head.revision){setStatus('Ya tienes la revisión más reciente.','ok');return;}if(!h.current)throw Error('La revisión remota ha desaparecido: conserva una copia local.');
  const envelope=await api.readEnvelope(token,h.current),snap=await decryptedRaw(envelope,phrase);await keepCache(h,envelope);if(dirty||seq!==changeNumber){conflict=true;dirty=true;setStatus('Hay cambios locales y remotos. Ninguno se ha sobrescrito.','warn');return;}
  stage='opening';try{await loadSnapshot(snap,{mode:'replace',source:'vault'});head=h;setStatus(`Revisión ${h.revision} descargada y verificada.`+backupStatus(h),'ok');}finally{stage='open'}
 }
 async function combine(){if(!conflict)return;if(!window.confirm('Combinará ambas copias. Se conservarán versiones divergentes como recuerdos separados y podrían reaparecer entradas eliminadas en un dispositivo. Revisa el resultado. ¿Combinar ahora?'))return;
  const h=await api.head(token);if(!h.current)throw Error('No hay revisión remota que combinar.');const envelope=await api.readEnvelope(token,h.current),remote=await decryptedRaw(envelope,phrase);await keepCache(h,envelope);const seq=changeNumber,local=rawSnapshot(await exportSnapshot());if(seq!==changeNumber)throw Error('Han aparecido nuevos cambios. Vuelve a combinar cuando termines de editar.');
  const combined=rawSnapshot(await mergeSnapshots(local,remote));if(seq!==changeNumber)throw Error('Han aparecido nuevos cambios; no se ha combinado nada.');stage='opening';try{await loadSnapshot(combined,{mode:'replace',source:'vault'});head=h;conflict=false;suspended=false;dirty=true;changeNumber++;setStatus('Copias combinadas en memoria; enviando la nueva revisión.');}finally{stage='open'}await sync();
 }
 async function closeSession(force=false){if(!active){resetSession();renderForm();setStatus('Sesión cerrada.');return true;}
  if(dirty&&!force){try{if(!conflict)await sync()}catch{}if(dirty){setStatus('Aún hay cambios no sincronizados. Descarga una copia cifrada antes de cerrar.','warn');return false;}}
  if(dirty&&force&&!window.confirm('Los cambios que no hayas sincronizado o descargado se perderán al bloquear. ¿Cerrar igualmente?'))return false;
  try{await onLock?.()}finally{resetSession();renderForm();setStatus('Bóveda bloqueada. Los textos y las credenciales de esta sesión se han retirado de la vista.');}return true;
 }
 async function begin(){if(!configured)throw Error('La sincronización está pendiente de configurar el servidor.');requireCrypto();session?.abort();session=new AbortController();api=createVaultApi(currentEndpoint,{fetchImpl,signal:session.signal});server=await api.status();stage=server.activated?'login':'activate';setStatus(server.activated?'Introduce tu frase para abrir la última revisión cifrada.':'Primera apertura: elige una frase que solo tú conozcas.');renderForm();}
 async function openInitial(useLocal){const raw=useLocal?rawSnapshot(await exportSnapshot()):emptySnapshot();const h=await api.head(token);if(h.current)throw apiError(409);await openWith(raw,h,{needsUpload:true});await sync();}
 function endpointForm(){if(!allowEndpointInput||stage!=='closed')return;const box=make('details','vault-endpoint'),summary=make('summary','',configured?'Cambiar conexión al Mac':'Configurar conexión al Mac'),label=make('label','vault-field'),input=make('input','');input.type='url';input.inputMode='url';input.autocomplete='off';input.spellcheck=false;input.placeholder='https://tu-mac.tu-red.ts.net/frecuencia-107';input.value=currentEndpoint||'';label.append(make('span','','Origen HTTPS del Mac'),input);const hint=make('p','muted fineprint','Comprueba que esta dirección corresponde a tu Mac y tu cuenta de Tailscale. Solo se recuerda la dirección; no se guarda ninguna frase, código o token. No se conectará hasta que lo elijas.');
  function selectEndpoint(value){if(active||stage!=='closed'||busy)return;if(value&&!window.confirm('¿Confirmas que esta dirección HTTPS pertenece a tu propio Mac? '+value))return;resetSession();cache?.close();currentEndpoint=value;configured=!!value;cache=configured?createVaultCache(value):null;try{if(value)localStorage.setItem(endpointKey,value);else localStorage.removeItem(endpointKey)}catch{setStatus('No se pudo recordar la dirección; se usará solo en esta pestaña.')}cacheLine.textContent='La última revisión verificada se conserva cifrada en este navegador si hay espacio.';renderForm();if(value)setStatus('Dirección configurada. Elige conectar cuando tu Mac esté encendido.');else setStatus('Dirección olvidada. No se borran las revisiones cifradas anteriores.');}
  const save=btn('Guardar dirección',()=>{try{selectEndpoint(validateVaultOrigin(input.value));}catch(e){setStatus(e.message||'La dirección no es válida.')}});box.append(summary,label,hint,save,btn('Olvidar dirección',()=>selectEndpoint('')));form.append(box);if(!configured)box.open=true;
 }
 function renderForm(){direct.replaceChildren();if(allowEndpointInput&&configured&&currentEndpoint&&new URL(currentEndpoint).origin!==location.origin){const a=make('a','button primary small','Abrir bóveda en el Mac · conexión directa');a.href=currentEndpoint.replace(/\/+$/,'')+'/#custodia';direct.append(a,make('p','muted fineprint','Si Safari bloquea la conexión de esta página a tu red privada, utiliza este acceso directo. Es la misma bóveda.'));}form.replaceChildren();if(!configured){form.append(make('p','vault-pending','Sincronización pendiente de configurar Drive. Las copias cifradas locales siguen disponibles.'));endpointForm();renderActions();return;}
  if(stage==='closed'){form.append(btn('Conectar con mi bóveda',()=>run(begin),'button primary'),btn('Recuperar copia del dispositivo',()=>run(recoverCache)),btn('Leer copia sin conexión',()=>run(readCache)));endpointForm();}
  else if(stage==='login'||stage==='activate'){
   const activation=stage==='activate';let code,again,mergeInput;
   form.append(make('p','muted fineprint','Acceso cifrado a Drive; la frase se conserva solo en esta pestaña.'));
   if(activation){const [w,i]=field('Código de activación de un solo uso','password','off');i.maxLength=43;form.append(w);code=i;}
   const [w,p]=field('Frase de acceso (al menos 8 caracteres; mejor 4 o más palabras)','password',activation?'new-password':'off');p.minLength=8;p.maxLength=4096;form.append(w);
   if(activation){const [v,i]=field('Repite la frase de acceso','password','new-password');i.minLength=8;i.maxLength=4096;form.append(v);again=i;}
   if(!activation){const l=make('label','vault-choice'),i=make('input','');i.type='checkbox';l.append(i,make('span','','Combinar expresamente los datos que ya tengo en este dispositivo con la copia remota, sin borrarlos.'));form.append(l);mergeInput=i;}
   const submit=make('button','button primary',activation?'Activar custodia':'Desbloquear');submit.type='submit';form.append(submit,btn('Cancelar',()=>run(()=>closeSession())));
   form.onsubmit=e=>{e.preventDefault();if(busy)return;let secret=p.value,codeValue=code?.value||'',matches=again?.value===secret,combineLocal=!!mergeInput?.checked;p.value='';if(code)code.value='';if(again)again.value='';void run(async()=>{
    if(secret.length<8)throw Error('Usa una frase de ocho caracteres o más.');if(activation&&(!matches||!codePattern.test(codeValue))){secret='';codeValue='';throw Error('Comprueba que ambas frases coincidan y el código tenga 43 caracteres.');}
    try{const salt=activation?authSalt():server.authSalt;const derived=await deriveVaultToken(secret,salt);if(activation){await api.activate(codeValue,salt,derived);server={...server,activated:true,authSalt:salt};}const h=await api.head(derived);phrase=secret;token=derived;secret='';codeValue='';head=h;
     if(!h.current){stage='initial';setStatus('Bóveda activa y vacía. Preparando tu primera copia sin borrar datos locales.');renderForm();try{const local=rawSnapshot(await exportSnapshot());await openWith(local,h,{needsUpload:true});await sync();return}catch(error){if(active)throw error;stage='initial';renderForm();throw error}}
     const envelope=await api.readEnvelope(token,h.current);let snap=await decryptedRaw(envelope,phrase);await keepCache(h,envelope);if(combineLocal){const local=rawSnapshot(await exportSnapshot());snap=rawSnapshot(await mergeSnapshots(local,snap));}await openWith(snap,h,{needsUpload:combineLocal});if(combineLocal)await sync();
    }catch(error){secret='';codeValue='';if(!active){resetSession();renderForm()}throw error;}
   });};
  } else if(stage==='initial'){
   form.append(make('p','','No hay datos cifrados en el servidor. La copia local original no se borra al elegir. Puedes empezar con ella o con una bóveda vacía.'),btn('Importar mis datos de este dispositivo',()=>run(()=>openInitial(true)),'button primary'),btn('Empezar vacía',()=>run(()=>openInitial(false))),btn('Cerrar sesión',()=>run(()=>closeSession())));
  }else if(active){form.append(make('p','vault-connected','Acceso privado abierto · memoria volátil · cifrado de extremo a extremo.'));}
  renderActions();
 }
 function renderActions(){actions.replaceChildren();if(!active)return;
  actions.append(btn('Sincronizar ahora',()=>run(async()=>{suspended=false;await sync()}),'button primary small'),btn('Buscar última revisión',()=>run(refresh)),btn('Descargar copia cifrada local',()=>run(downloadLocal)),btn('Descargar copia remota',()=>run(downloadRemote)),btn('Descargar revisión anterior',()=>run(downloadPrevious)),btn('Recuperar copia del dispositivo',()=>run(recoverCache)),btn('Bloquear',()=>run(()=>closeSession())));
  if(conflict)actions.append(btn('Combinar ambas copias',()=>run(combine),'button primary small'));
  if(dirty)actions.append(btn('Cerrar sin sincronizar',()=>run(()=>closeSession(true))));
  if(busy)for(const b of actions.querySelectorAll('button'))b.disabled=true;
 }
 const beforeUnload=e=>{if(active&&dirty){e.preventDefault();e.returnValue='';}};
 const pageHide=e=>{if(e.persisted){const wasActive=active;offlineDialog?.close();resetSession();if(wasActive)void onLock?.();renderForm();setStatus('Bóveda bloqueada al salir de esta página.')}};
 window.addEventListener('beforeunload',beforeUnload);window.addEventListener('pagehide',pageHide);
 root.classList.add('panel','vault-panel');root.replaceChildren(title,intro,stateLine,direct,cacheLine,form,actions,warning);renderForm();if(configured&&autoConnect)queueMicrotask(()=>void run(begin));
 function librarySession(){if(!active||!token)throw Error('Abre tu bóveda.');const own=session;const check=()=>{if(!active||!token||own!==session||own.signal.aborted)throw Error('Bóveda cerrada.');};return {
  head:()=>{check();return api.libraryHead(token)},manifest:h=>{check();return api.libraryManifest(token,h)},write:(bytes,r)=>{check();return api.libraryWrite(token,bytes,r)},get:(id,i,hash)=>{check();return api.libraryGet(token,id,i,hash)},put:(id,i,b,h)=>{check();return api.libraryPut(token,id,i,b,h)},backup:(id,i)=>{check();return api.libraryBackup(token,id,i)},seal:v=>{check();return sealManifest(v,phrase)},open:bytes=>{check();return openManifest(bytes,phrase)},fileKey:id=>{check();return deriveFileKey(phrase,id)},notes:async()=>{check();const h=await api.head(token);if(!h.current)throw Error('Guarda primero tu bóveda.');return {revision:h.revision,envelope:await api.readEnvelope(token,h.current)}}
 };}
 return {librarySession,notifyChange,isUnlocked:()=>active,listPersonalAudio:()=>{if(!active||!token)throw Error('Bóveda cerrada.');return api.listPersonalAudio(token)},readPersonalAudio:track=>{if(!active||!token)throw Error('Bóveda cerrada.');return api.readPersonalAudio(token,track)},lock:()=>run(()=>closeSession()),syncNow:()=>run(async()=>{suspended=false;await sync()}),refresh:()=>run(refresh),destroy(){destroyed=true;window.removeEventListener('beforeunload',beforeUnload);window.removeEventListener('pagehide',pageHide);offlineDialog?.close();cache?.close();const wasActive=active;resetSession();if(wasActive)void onLock?.();root.replaceChildren();}};
}
