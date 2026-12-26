/* Private independent library: only authenticated, encrypted chunks go to Drive. */
import {LIB_CHUNK,hashBytes,validManifest,emptyLibrary,encryptChunk,decryptChunk,safePreviewMime,filterLibrary,mediaCategory,openManifest,deriveFileKey} from './library-core.mjs?v=1.4.0';
const $=(s,r=document)=>r.querySelector(s);
const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a};
const button=(text,handler,cls='button ghost small')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',handler);return b};
const sizes=n=>n<1024? n+' B':n<1048576?(n/1024).toFixed(1)+' KiB':n<1073741824?(n/1048576).toFixed(1)+' MiB':(n/1073741824).toFixed(2)+' GiB';
const labels={audio:'Audio',video:'Vídeo',image:'Imagen',pdf:'PDF',document:'Documento'};
const symbols={audio:'♪',video:'▷',image:'◈',pdf:'PDF',document:'▤'};
const fileName=n=>n.replace(/[\/\\\u0000-\u001f]/g,'_').slice(0,240)||'Archivo-107';
const isConflict=e=>e?.status===409||e?.message?.includes('revisión más reciente');
export function createLibraryCache(indexedDBImpl=globalThis.indexedDB){
 let dbPromise;
 function open(){if(!indexedDBImpl)throw Error('Este navegador no dispone de almacenamiento cifrado sin conexión.');if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const req=indexedDBImpl.open('frecuencia107-library-cipher-v1',1);req.onupgradeneeded=()=>{req.result.createObjectStore('cipherChunks');req.result.createObjectStore('cipherCatalog')};req.onsuccess=()=>resolve(req.result);req.onerror=()=>{dbPromise=null;reject(Error('No se pudo abrir la memoria cifrada local.'))};req.onblocked=()=>{dbPromise=null;reject(Error('Cierra otras pestañas de Frecuencia 107.'))}});return dbPromise}
 async function get(store,key){const db=await open();return new Promise((resolve,reject)=>{const r=db.transaction(store,'readonly').objectStore(store).get(key);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(Error('No se pudo leer la memoria cifrada.'))})}
 async function write(store,fn){const db=await open();return new Promise((resolve,reject)=>{const t=db.transaction(store,'readwrite'),s=t.objectStore(store);let result;t.oncomplete=()=>resolve(result);t.onabort=()=>reject(Error('El dispositivo no dispone de espacio o permiso suficiente.'));t.onerror=()=>{};try{result=fn(s)}catch(e){try{t.abort()}catch{}reject(e)}})}
 const key=(id,index)=>id+':'+index;
 return {
  async manifest(){return get('cipherCatalog','latest')},
  async saveManifest(revision,bytes){const b=new Uint8Array(bytes).slice().buffer;return write('cipherCatalog',s=>{const q=s.get('latest');q.onsuccess=()=>{if(!q.result||q.result.revision<=revision)s.put({revision,bytes:b},'latest')}})},
  async getChunk(id,index,hash){const r=await get('cipherChunks',key(id,index));if(!r||r.hash!==hash)return null;const b=new Uint8Array(r.bytes);if(await hashBytes(b)!==hash)return null;return b},
  async putChunk(id,index,hash,bytes){const b=new Uint8Array(bytes);if(await hashBytes(b)!==hash)throw Error('No se guardó un fragmento alterado.');return write('cipherChunks',s=>s.put({hash,bytes:b.slice().buffer},key(id,index)))},
  async forget(item){return write('cipherChunks',s=>{for(let i=0;i<item.hashes.length;i++)s.delete(key(item.id,i))})},
  async available(item){for(let i=0;i<item.hashes.length;i++){const r=await get('cipherChunks',key(item.id,i));if(!r||r.hash!==item.hashes[i])return false}return true}
 };
}
export async function uploadLibraryFile(session,file,{onProgress=()=>{},check=()=>{}}={}){
 if(!file||!Number.isSafeInteger(file.size)||file.size<1)throw Error('Elige un archivo que no esté vacío.');
 const id=crypto.randomUUID(),key=await session.fileKey(id),hashes=[];
 for(let i=0,offset=0;offset<file.size;i++,offset+=LIB_CHUNK){
  check();const plain=new Uint8Array(await file.slice(offset,offset+LIB_CHUNK).arrayBuffer());check();
  const cipher=await encryptChunk(key,id,i,file.size,plain),hash=await hashBytes(cipher);plain.fill(0);check();await session.put(id,i,cipher,hash);check();hashes.push(hash);onProgress(Math.min(offset+LIB_CHUNK,file.size),file.size);
 }
 return {id,name:String(file.name||'Archivo').slice(0,1024),size:file.size,mime:String(file.type||'application/octet-stream').slice(0,200),hashes,created:new Date().toISOString(),tags:[],favorite:false,icloud:false,drive:true,source:'archivo local'};
}
export async function readLibraryFile(session,item,{cache,onProgress=()=>{},check=()=>{},writer=null,offlineOnly=false}={}){
 const key=await session.fileKey(item.id),parts=[];let total=0;
 try{for(let i=0;i<item.hashes.length;i++){
  check();const hash=item.hashes[i];let cipher=cache?await cache.getChunk(item.id,i,hash).catch(()=>null):null;
  if(!cipher){if(offlineOnly)throw Error('Este archivo no está disponible sin conexión.');cipher=await session.get(item.id,i,hash)}
  check();if(await hashBytes(cipher)!==hash)throw Error('Archivo incompleto o modificado.');
  const plain=await decryptChunk(key,item.id,i,item.size,cipher);check();
  if(writer){await writer.write(plain);plain.fill(0)}else parts.push(plain);
  total+=Math.min(LIB_CHUNK,item.size-i*LIB_CHUNK);onProgress(total,item.size);
 }check();if(total!==item.size)throw Error('Tamaño de archivo incorrecto.');
 if(writer){await writer.close();return null}
 const blob=new Blob(parts,{type:safePreviewMime(item)});for(const p of parts)p.fill(0);return blob;
 }catch(e){if(writer)await writer.abort?.().catch(()=>{});for(const p of parts)p.fill(0);throw e}
}
export async function commitLibrary(session,mutate,{onManifest=()=>{},check=()=>{}}={}){
 for(let attempt=0;attempt<2;attempt++){
  check();const h=await session.head();check();
  const encrypted=h.manifest?await session.manifest(h):null;check();
  const previous=encrypted?await session.open(encrypted):emptyLibrary();
  if(previous.revision!==h.revision)throw Error('Revisión de biblioteca inconsistente.');
  const next=validManifest({version:1,revision:h.revision+1,items:mutate(previous.items)});
  const bytes=await session.seal(next);check();
  try{const response=await session.write(bytes,h.revision);check();
   if(response?.revision!==next.revision){const confirm=await session.head();check();if(confirm.revision!==next.revision||confirm.manifest?.sha256!==await hashBytes(bytes))throw Error('No se pudo confirmar la revisión del catálogo. Recarga antes de repetir.')}
   await onManifest(next,bytes);return next;
  }catch(e){if(attempt===0&&isConflict(e))continue;throw e}
 }
 throw Error('Hay cambios de otro dispositivo. Actualiza la biblioteca.');
}
export function mountLibrary(root,{getSession,notify=()=>{},cache=createLibraryCache()}={}){
 if(!root)throw Error('Falta el espacio Biblioteca 107.');
 let manifest=emptyLibrary(),session=null,revisionGeneration=0,busy=false,loaded=false,selectedFile=null;
 let query='',kind='all',favorites=false,detail=null,objectUrl=null;
 let pendingBackup=new Set();
 root.classList.add('panel','library-panel');root.hidden=true;
 const status=el('p','muted library-status','Abre tu universo para consultar tus archivos.'),progress=el('progress','library-progress'),list=el('div','library-list'),count=el('p','muted fineprint library-count'),fileInput=el('input','visible-file'),search=el('input',''),filter=el('select','');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');progress.hidden=true;progress.max=100;progress.value=0;progress.setAttribute('aria-label','Progreso de archivo');
 fileInput.type='file';fileInput.multiple=true;fileInput.id='libraryFileInput';fileInput.setAttribute('aria-label','Añadir archivos a Biblioteca 107');search.type='search';search.placeholder='Buscar nombre o etiqueta…';search.setAttribute('aria-label','Buscar en la biblioteca');
 for(const [k,v] of [['all','Todos los archivos'],['image','Imágenes'],['audio','Audio'],['video','Vídeos'],['pdf','PDF'],['document','Documentos']]){const opt=el('option','',v);opt.value=k;filter.append(opt)}filter.setAttribute('aria-label','Filtrar archivos por tipo');
 const add=button('Cifrar y guardar en Drive',()=>void runUpload(),'button primary small'),refresh=button('Actualizar',()=>void perform(load),'button ghost small'),fav=button('☆ Favoritos',()=>{favorites=!favorites;fav.textContent=favorites?'★ Favoritos':'☆ Favoritos';fav.setAttribute('aria-pressed',String(favorites));render()});
 fav.setAttribute('aria-pressed','false');
 const intro=el('div','library-header');intro.append(el('p','eyebrow','BIBLIOTECA 107'),el('h2','','Tus archivos, tu universo'),el('p','muted','Libros, fotografías, vídeos, música y documentos en Drive, cifrados antes de salir de este dispositivo. Las estrellas de tu bitácora siguen abajo.'));
 const importLabel=el('label','library-upload-label','Seleccionar uno o varios archivos');importLabel.htmlFor='libraryFileInput';
 const uploadBox=el('details','library-upload');uploadBox.append(el('summary','','Añadir archivos'),importLabel,fileInput,add,el('p','muted fineprint','Se procesan fragmentos de 4 MiB. No hay un pequeño límite global de la biblioteca; se aplican el espacio de Drive y del dispositivo. Safari prepara las descargas en memoria; archivos muy grandes pueden necesitar un navegador que permita guardado por fragmentos.'));
 const tools=el('div','library-controls');tools.append(search,filter,fav,refresh);
 root.replaceChildren(intro,uploadBox,tools,status,progress,count,list);
 function updateControls(){for(const x of [add,fileInput,refresh])x.disabled=busy||!session;add.disabled=busy||!session||!fileInput.files?.length}
 function say(message){status.textContent=message}
 function showProgress(done,total,label){progress.hidden=false;progress.value=total?Math.round(done/total*100):0;say(label+' · '+sizes(done)+' / '+sizes(total))}
 function clearDetail(){if(detail?.open)detail.close();if(detail){detail.replaceChildren();detail.remove();detail=null}if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=null}selectedFile=null}
 function check(g){if(g!==revisionGeneration||!session)throw Error('La bóveda está cerrada.')}
 async function perform(fn){if(!session||busy)return;const g=revisionGeneration;busy=true;updateControls();try{await fn(g);check(g)}catch(e){if(g===revisionGeneration)say(e.message||'La operación no se completó.')}finally{if(g===revisionGeneration){busy=false;progress.hidden=true;updateControls();render()}}}
 async function acceptManifest(next,bytes){manifest=next;loaded=true;if(bytes)await cache.saveManifest(next.revision,bytes).catch(()=>{});render()}
 async function load(g){say('Consultando biblioteca cifrada…');const h=await session.head();check(g);const bytes=h.manifest?await session.manifest(h):null;check(g);const next=bytes?await session.open(bytes):emptyLibrary();check(g);if(next.revision!==h.revision)throw Error('Catálogo y revisión no coinciden.');await acceptManifest(next,bytes);check(g);say('Biblioteca sincronizada · revisión '+next.revision+(h.icloudBackup==='pending'?' · Hay respaldos pendientes.':'.'))}
 async function mutate(mutator,g){return commitLibrary(session,mutator,{check:()=>check(g),onManifest:(next,bytes)=>{check(g);return acceptManifest(next,bytes)}})}
 async function runUpload(){const files=[...fileInput.files];if(!files.length)return;await perform(async g=>{let done=0;const total=files.reduce((n,f)=>n+f.size,0);for(const file of files){check(g);const item=await uploadLibraryFile(session,file,{check:()=>check(g),onProgress:value=>showProgress(done+value,total,'Cifrando '+file.name)});await mutate(items=>[...items,item],g);done+=file.size;showProgress(done,total,'Guardado '+file.name)}
  fileInput.value='';uploadBox.open=false;say(files.length+' archivo(s) guardado(s) y verificado(s) en Drive.');notify('Biblioteca actualizada.');})}
 function render(){updateControls();if(!session){list.replaceChildren();count.textContent='';return}const result=filterLibrary(manifest.items,query,kind,favorites);count.textContent=result.length+' de '+manifest.items.length+' archivo(s) · '+sizes(manifest.items.reduce((n,x)=>n+x.size,0));list.replaceChildren();
  if(!result.length){list.append(el('p','empty',loaded?'Todavía no hay archivos en este filtro.':'Cargando biblioteca…'));return}
  for(const item of result){const cat=mediaCategory(item),row=el('article','library-item'),icon=el('span','library-icon',symbols[cat]),content=button('',()=>openDetail(item),'library-open');icon.setAttribute('aria-hidden','true');content.append(el('strong','',item.name),el('span','muted fineprint',labels[cat]+' · '+sizes(item.size)+(item.tags.length?' · '+item.tags.join(' · '):'')));const star=button(item.favorite?'★':'☆',()=>void perform(async g=>{await mutate(items=>items.map(x=>x.id===item.id?{...x,favorite:!item.favorite}:x),g);say(item.favorite?'Retirado de favoritos.':'Marcado como favorito. Puedes guardarlo sin conexión.')}),'library-star');star.setAttribute('aria-label',item.favorite?'Quitar de favoritos':'Marcar favorito');star.setAttribute('aria-pressed',String(item.favorite));star.disabled=busy;row.append(icon,content,star);list.append(row)}
 }
 function openDetail(item){clearDetail();if(!session)return;selectedFile=item;const g=revisionGeneration;detail=el('dialog','library-detail');const d=detail,head=el('div','dialog-header'),title=el('h3','',item.name),close=button('×',()=>d.close(),'close');close.setAttribute('aria-label','Cerrar archivo');head.append(title,close);const meta=el('p','muted',labels[mediaCategory(item)]+' · '+sizes(item.size)+' · '+item.created.slice(0,10));const tagLabel=el('label','', 'Etiquetas (separadas por comas)'),tags=el('input','');tags.value=item.tags.join(', ');tags.maxLength=1000;tagLabel.append(tags);const result=el('p','muted fineprint','Archivo guardado en Drive.');result.setAttribute('role','status');const previewBox=el('div','library-preview');const actions=el('div','wrap-actions');let detailBusy=false;
  async function localAction(fn){if(detailBusy||!d.open||!session)return;detailBusy=true;for(const b of actions.querySelectorAll('button'))b.disabled=true;const alive=()=>{check(g);if(!d.open||detail!==d)throw Error('Vista cerrada.')};try{await fn(alive);alive()}catch(e){if(d.open&&detail===d)result.textContent=e.message||'No se completó la operación.'}finally{detailBusy=false;if(d.open&&detail===d)for(const b of actions.querySelectorAll('button'))b.disabled=false}}
  const changeTags=button('Guardar etiquetas',()=>void localAction(async alive=>{const t=[...new Set(tags.value.split(',').map(s=>s.trim()).filter(Boolean))].slice(0,100).map(s=>s.slice(0,100));await mutate(items=>items.map(x=>x.id===item.id?{...x,tags:t}:x),g);alive();result.textContent='Etiquetas guardadas.'}));
  const loadBlob=async alive=>readLibraryFile(session,item,{cache,check:alive,onProgress:(done,total)=>{result.textContent='Descifrando · '+sizes(done)+' / '+sizes(total)}});
  function blobLink(blob,download){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=URL.createObjectURL(blob);const a=el('a','button ghost small',download?'Descargar archivo':'Abrir PDF');a.href=objectUrl;if(download)a.download=fileName(item.name);else{a.target='_blank';a.rel='noopener noreferrer'}return a}
  const preview=button('Preparar vista previa',()=>void localAction(async alive=>{const mime=safePreviewMime(item);if(mime==='application/octet-stream'){result.textContent='Este tipo no se ejecuta en el navegador; utiliza Descargar.';return}const blob=await loadBlob(alive);alive();previewBox.replaceChildren();if(mime==='application/pdf'){const a=blobLink(blob,false);previewBox.append(a,el('p','muted fineprint','Toca Abrir PDF para abrirlo en el visor del dispositivo.'))}else{if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=URL.createObjectURL(blob);const media=el(mime.startsWith('image/')?'img':mime.startsWith('audio/')?'audio':'video');media.src=objectUrl;if(media.tagName==='IMG')media.alt=item.name;else{media.controls=true;media.preload='metadata';media.playsInline=true}previewBox.append(media)}result.textContent='Vista preparada en este dispositivo.'}));
  const download=button('Descargar',()=>{if(typeof window.showSaveFilePicker==='function'){void (async()=>{try{const handle=await window.showSaveFilePicker({suggestedName:fileName(item.name)});if(!d.open||detail!==d)return;await localAction(async alive=>{const writer=await handle.createWritable();await readLibraryFile(session,item,{cache,check:alive,writer,onProgress:(done,total)=>{result.textContent='Guardando · '+sizes(done)+' / '+sizes(total)}});result.textContent='Archivo guardado en el dispositivo.'})}catch(e){if(e.name!=='AbortError'&&d.open)void localAction(async alive=>{const blob=await loadBlob(alive);alive();previewBox.replaceChildren(blobLink(new Blob([blob],{type:'application/octet-stream'}),true));result.textContent='Archivo listo. Toca Descargar archivo para guardarlo con el selector de tu dispositivo.'})}})();return}void localAction(async alive=>{const blob=await loadBlob(alive);alive();previewBox.replaceChildren(blobLink(new Blob([blob],{type:'application/octet-stream'}),true));result.textContent='Archivo listo. Toca Descargar archivo para guardarlo con el selector de tu dispositivo.'})},'button primary small');
  const pin=button('Guardar sin conexión',()=>void localAction(async alive=>{const h=await session.head(),sealed=await session.manifest(h);alive();if(!sealed)throw Error('No hay catálogo guardado.');const newest=await session.open(sealed);alive();const latest=newest.items.find(x=>x.id===item.id);if(!latest?.favorite){result.textContent='Marca como favorito primero.';return}if(latest.hashes.join(',')!==item.hashes.join(','))throw Error('El archivo cambió; actualiza la biblioteca.');await cache.saveManifest(h.revision,sealed);alive();const local=await cache.manifest();if(!local||local.revision<h.revision)throw Error('No se pudo guardar el catálogo cifrado local.');for(let i=0;i<item.hashes.length;i++){alive();const h=item.hashes[i],existing=await cache.getChunk(item.id,i,h);if(!existing){const bytes=await session.get(item.id,i,h);alive();await cache.putChunk(item.id,i,h,bytes)}result.textContent='Guardando copia cifrada '+(i+1)+' / '+item.hashes.length}alive();result.textContent='Favorito guardado cifrado en este dispositivo, disponible sin conexión.';pin.textContent='Copia local guardada';forget.hidden=false}));
  const forget=button('Retirar copia local',()=>void localAction(async alive=>{await cache.forget(item);alive();forget.hidden=true;pin.textContent='Guardar sin conexión';result.textContent='Copia sin conexión retirada. El archivo sigue en Drive.'}));forget.hidden=true;pin.hidden=!item.favorite;
  const backupBtn=button('Respaldo Mac/iCloud',()=>void localAction(async alive=>{let saved=true;for(let i=0;i<item.hashes.length;i++){alive();const r=await session.backup(item.id,i);if(r?.icloudBackup!=='saved')saved=false;result.textContent='Respaldo solicitado · '+(i+1)+' de '+item.hashes.length}alive();if(saved){await mutate(items=>items.map(x=>x.id===item.id?{...x,icloud:true}:x),g);result.textContent='Respaldo confirmado por el servidor.'}else{pendingBackup.add(item.id);result.textContent='Respaldo en cola, pendiente de confirmación. El archivo sigue en Drive.'}}));
  if(item.icloud)result.textContent='Archivo en Drive · respaldo confirmado previamente.';else if(pendingBackup.has(item.id))result.textContent='Respaldo solicitado · pendiente de confirmación.';
  actions.append(preview,download,pin,forget,backupBtn);d.append(head,meta,tagLabel,changeTags,actions,result,previewBox);d.addEventListener('close',()=>{if(detail===d){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;detail=null;selectedFile=null}d.replaceChildren();d.remove()},{once:true});document.body.append(d);d.showModal();cache.available(item).then(ok=>{if(ok&&d.open&&detail===d){pin.textContent='Copia local guardada';forget.hidden=false}}).catch(()=>{});
 }
 search.addEventListener('input',()=>{query=search.value;render()});filter.addEventListener('change',()=>{kind=filter.value;render()});fileInput.addEventListener('change',()=>{updateControls();if(fileInput.files.length)say(fileInput.files.length+' archivo(s) seleccionados. Se cifrarán al guardar.')});
 function lock(){revisionGeneration++;session=null;busy=false;loaded=false;manifest=emptyLibrary();pendingBackup.clear();clearDetail();search.value='';fileInput.value='';query='';filter.value=kind='all';favorites=false;fav.textContent='☆ Favoritos';fav.setAttribute('aria-pressed','false');uploadBox.open=false;progress.hidden=true;say('Biblioteca bloqueada.');list.replaceChildren();count.textContent='';root.hidden=true}
 function unlock(){if(session)return;try{session=getSession();revisionGeneration++;root.hidden=false;updateControls();void perform(load)}catch(e){say(e.message||'Abre tu universo.');root.hidden=true}}
 return {unlock,lock,refresh:()=>void perform(load)};
}
/* Only a separately authenticated, read-only cached library is opened offline.
   It has no network session and stores neither plaintext nor phrase. */
export async function appendOfflineLibrary(root,phrase,{cache=createLibraryCache(),isOpen=()=>true}={}){
 let secret=phrase;const record=await cache.manifest().catch(()=>null);
 if(!record){if(isOpen())root.append(el('p','muted','No hay una biblioteca cifrada guardada en este dispositivo.'));return ()=>{secret=''}}
 const catalog=await openManifest(new Uint8Array(record.bytes),secret);
 if(!isOpen()){secret='';return ()=>{}}
 const files=[];for(const item of catalog.items.filter(x=>x.favorite)){if(await cache.available(item).catch(()=>false))files.push(item)}
 if(!isOpen()){secret='';return ()=>{}}
 const container=el('section','library-offline');container.append(el('h3','','Biblioteca 107 · favoritos sin conexión'),el('p','muted','Copia cifrada local, revisión '+catalog.revision+'. Solo los favoritos descargados previamente. No se conectará a Drive.'));
 let generation=0,url=null;
 for(const item of files){const row=el('article','library-offline-item'),p=el('p','muted fineprint',sizes(item.size)+' · '+labels[mediaCategory(item)]),slot=el('div','library-preview'),name=el('strong','',item.name);const prepare=button('Descifrar archivo',()=>void(async()=>{const own=generation;prepare.disabled=true;try{const check=()=>{if(!isOpen()||generation!==own||!secret)throw Error('Copia cerrada.')};const blob=await readLibraryFile({fileKey:id=>deriveFileKey(secret,id)},item,{cache,check,offlineOnly:true,onProgress:(n,t)=>{p.textContent='Descifrando · '+sizes(n)+' / '+sizes(t)}});check();if(url)URL.revokeObjectURL(url);const mime=safePreviewMime(item);url=URL.createObjectURL(blob);container.querySelectorAll('.library-preview').forEach(x=>x.replaceChildren());if(mime==='application/pdf'){const view=el('a','button ghost small','Abrir PDF');view.href=url;view.target='_blank';view.rel='noopener noreferrer';slot.append(view)}else if(mime.startsWith('image/')||mime.startsWith('audio/')||mime.startsWith('video/')){const media=el(mime.startsWith('image/')?'img':mime.startsWith('audio/')?'audio':'video');media.src=url;if(media.tagName==='IMG')media.alt=item.name;else{media.controls=true;media.preload='metadata';media.playsInline=true}slot.append(media)}const a=el('a','button ghost small','Descargar archivo');a.href=url;a.download=fileName(item.name);slot.append(a);p.textContent='Preparado de forma local.'}catch(e){if(isOpen())p.textContent=e.message||'No se pudo descifrar.'}finally{prepare.disabled=false}})());row.append(name,p,prepare,slot);container.append(row)}
 if(!files.length)container.append(el('p','muted','No hay favoritos completos guardados para leer sin conexión.'));
 root.append(container);return ()=>{generation++;secret='';if(url)URL.revokeObjectURL(url);container.replaceChildren();container.remove()}
}
