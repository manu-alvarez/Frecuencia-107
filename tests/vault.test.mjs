import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pbkdf2Sync} from 'node:crypto';
import { backup, encryptBackup, decryptBackup, newEntry, to64 } from '../docs/core.mjs';
import { authSalt, deriveVaultToken, sha256, createVaultApi, validateHead, mergeVaultSnapshots, rawSnapshot, createVaultCache, validateVaultOrigin, initialVaultSnapshot } from '../docs/vault.mjs';
const endpoint='https://vault.example.invalid/v1';
const phrase='Una frase inventada exclusivamente para QA';
const sample=backup([newEntry({title:'Estrella de prueba',text:'Hola QA',category:'recuerdo',date:'2026-12-26'})],'ancla QA',[],'2015-07-19');
const CK=262144;
function makeMock({corrupt=false}={}){
 let auth=null,salt=null,state={revision:0,current:null,previous:null,updatedAt:null};const staging=new Map(),saved=new Map(),calls=[];let badChunk=corrupt;
 const reply=(status,x)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
 return {calls,saved,staging,get state(){return state},set corrupt(v){badChunk=v},fetch:async (url,options)=>{
  const path=new URL(url).pathname.replace('/v1',''),method=options.method,token=options.headers.Authorization?.slice(7);calls.push({path,method,body:options.body,token});assert.equal(options.cache,'no-store');assert.equal(options.credentials,'omit');
  const body=()=>JSON.parse(options.body);if(path==='/status')return reply(200,{activated:!!auth,authSalt:salt,iterations:600000,authVersion:auth?1:0,chunkSize:CK,maxBytes:67108864});
  if(path==='/activate'){if(auth)return reply(409,{});const b=body();salt=b.authSalt;auth=b.authToken;return reply(200,{ok:true});}
  if(!auth||auth!==token)return reply(401,{});
  if(path==='/head')return reply(200,state);
  if(path==='/uploads'&&method==='POST'){const b=body();if(b.expectedRevision!==state.revision)return reply(409,{error:'conflict'});staging.set(b.id,{...b,parts:[]});return reply(200,{ok:true,id:b.id});}
  let m=/^\/uploads\/([^/]+)(?:\/(\d+|commit))?$/.exec(path);
  if(m){let rec=staging.get(m[1]);if(!rec)return reply(404,{});if(method==='DELETE'){staging.delete(m[1]);return reply(200,{ok:true})}
   if(m[2]==='commit'){if(rec.expectedRevision!==state.revision)return reply(409,{error:'conflict'});let full=rec.parts.join('');assert.equal(await sha256(full),rec.sha256);assert.equal(full.length,rec.bytes);let snapshot={id:rec.id,revision:state.revision+1,bytes:rec.bytes,chunks:rec.chunks,sha256:rec.sha256};saved.set(rec.id,rec.parts);state={revision:snapshot.revision,current:snapshot,previous:state.current,updatedAt:new Date().toISOString()};staging.delete(rec.id);return reply(200,state)}
   if(method==='PUT'){assert.equal(await sha256(options.body),options.headers['X-Chunk-SHA256']);rec.parts[Number(m[2])]=options.body;return reply(200,{ok:true})}
  }
  m=/^\/snapshots\/([^/]+)\/(\d+)$/.exec(path);if(m){const part=saved.get(m[1])?.[Number(m[2])];if(!part)return reply(404,{});return new Response(badChunk?'X'+part.slice(1):part,{headers:{'X-Chunk-SHA256':await sha256(part),'Content-Length':String(part.length)}})}
  return reply(404,{});
 }};
}
const activation='Q'.repeat(43);
async function start(mock){const api=createVaultApi(endpoint,{fetchImpl:mock.fetch});const status=await api.status();assert.equal(status.activated,false);const salt=authSalt(),token=await deriveVaultToken(phrase,salt);await api.activate(activation,salt,token);return {api,salt,token};}

test('auth deriva un bearer separado del secreto; concuerda con Node PBKDF2',async()=>{const salt='abcdefghijklmnopqrstuv';assert.equal(await deriveVaultToken(phrase,salt),pbkdf2Sync(phrase,'Frecuencia107-auth-v1:'+salt,600000,32,'sha256').toString('hex'));assert.equal(authSalt().length,22);await assert.rejects(deriveVaultToken('',salt));});
test('cifrado, multipart, descarga íntegra y CAS: no se transmite texto ni frase',async()=>{
 const mock=makeMock(),{api,token}=await start(mock),first=await api.head(token);assert.equal(first.revision,0);
 const entry={...sample.entries[0],attachments:[{id:'audio',name:'test.wav',type:'audio/wav',size:400000}]};const raw=backup([entry],sample.anchor,[{entryId:entry.id,id:'audio',data:to64(new Uint8Array(400000).fill(61))}],sample.profileBirth);
 const envelope=await encryptBackup(raw,phrase);const result=await api.putEnvelope(token,envelope,first.revision);assert.equal(result.revision,1);assert.ok(result.current.chunks>2);assert.ok(mock.calls.every(x=>!String(x.body).includes('Estrella de prueba')&&!String(x.body).includes(phrase)&&!String(x.body).includes('ancla QA')));
 const uploaded=await api.readEnvelope(token,result.current);const open=await decryptBackup(uploaded,phrase);assert.equal(open.entries[0].title,'Estrella de prueba');assert.equal(open.files[0].data,raw.files[0].data);
 await assert.rejects(api.putEnvelope(token,envelope,0),e=>e.status===409);assert.equal(mock.state.revision,1);assert.equal(mock.staging.size,0);
 await assert.rejects(api.head('0'.repeat(64)),e=>e.status===401);mock.corrupt=true;await assert.rejects(api.readEnvelope(token,result.current),/alterado/);
});
test('fusión explícita retiene variantes y bytes sin sobrescribir entradas',()=>{
 const e={...sample.entries[0],attachments:[{id:'photo',name:'photo.png',type:'image/png',size:2}]};
 const l=backup([{...e,text:'variante local'}],'ancla local',[{entryId:e.id,id:'photo',data:to64(Uint8Array.from([1,2]))}],'2015-07-19');
 const r=backup([{...e,text:'variante remota'}],'ancla remota',[{entryId:e.id,id:'photo',data:to64(Uint8Array.from([3,4]))}],'2015-07-20');
 const result=mergeVaultSnapshots(l,r);assert.equal(result.entries.length,4);assert.equal(result.files.length,2);const local=result.entries.find(x=>x.text==='variante local');assert.notEqual(local.id,e.id);assert.equal(result.files.find(f=>f.entryId===local.id).data,l.files[0].data);assert.equal(result.files.find(f=>f.entryId===e.id).data,r.files[0].data);assert.equal(result.anchor,'ancla remota');assert.ok(result.entries.some(e=>e.text==='ancla local'));assert.equal(rawSnapshot(result).version,2);
 const same=mergeVaultSnapshots(r,r);assert.equal(same.entries.length,1);assert.equal(same.files.length,1);
});
test('rechaza encabezados incoherentes y HTTP no seguro',()=>{assert.throws(()=>validateHead({revision:2,current:null,previous:null}));assert.throws(()=>createVaultApi('http://example.invalid'));});

// Tiny synthetic IndexedDB boundary: verifies exactly what is handed to storage,
// no browser or network calls; physical Safari storage remains to be tested.
function mockIdb(){
 const map=new Map();let exists=false;
 const db={objectStoreNames:{contains:()=>exists},createObjectStore(){exists=true;},close(){},transaction(){const tx={objectStore(){return {get(key){const req={};queueMicrotask(()=>{req.result=map.get(key);req.onsuccess?.();queueMicrotask(()=>tx.oncomplete?.())});return req;},put(value,key){map.set(key,structuredClone(value));}}},abort(){tx.onabort?.()}};return tx;}};
 return {map,api:{open(){const r={};queueMicrotask(()=>{r.result=db;if(!exists)r.onupgradeneeded?.();r.onsuccess?.()});return r}}};}
test('la copia en dispositivo solo guarda revisión y sobre AES-GCM; conserva la más reciente',async()=>{
 const mock=mockIdb(),cache=createVaultCache(endpoint,{indexedDBImpl:mock.api});
 const envelope=await encryptBackup(sample,phrase);assert.equal(await cache.get(),null);assert.equal(await cache.put(3,envelope),true);assert.equal(await cache.put(2,envelope),false);
 assert.equal(mock.map.size,1);const record=[...mock.map.values()][0];assert.deepEqual(Object.keys(record).sort(),['envelope','revision']);assert.equal(record.revision,3);assert.ok(!JSON.stringify(record).includes(phrase));assert.ok(!JSON.stringify(record).includes('Estrella de prueba'));assert.equal((await decryptBackup((await cache.get()).envelope,phrase)).entries[0].title,'Estrella de prueba');
 const other=createVaultCache('https://otro.example.invalid:18491',{indexedDBImpl:mock.api});assert.equal(await other.get(),null);cache.close();other.close();
});
test('origen manual estricto: permite HTTPS con puerto y ruta dedicada; rechaza otras rutas, credenciales y parámetros',()=>{
 assert.equal(validateVaultOrigin('https://mac.example/frecuencia-107/'),'https://mac.example/frecuencia-107');
 assert.equal(validateVaultOrigin('https://mi-mac.example.invalid:18491/'),'https://mi-mac.example.invalid:18491');for(const url of ['http://example.invalid','https://example.invalid/v1','https://example.invalid?a=1','https://user:pass@example.invalid','https://example.invalid/#hash','https://example.invalid/../','https://example.invalid/security'])assert.throws(()=>validateVaultOrigin(url));
});

test('estado de primera activación y versiones posteriores',async()=>{for(const [activated,authVersion] of [[false,0],[true,1],[true,2]]){const api=createVaultApi(endpoint,{fetchImpl:async()=>new Response(JSON.stringify({activated,authVersion,authSalt:activated?authSalt():null,iterations:600000,chunkSize:CK,maxBytes:67108864}),{status:200,headers:{'Content-Type':'application/json'}})});const result=await api.status();assert.equal(result.authVersion,authVersion)}});

test('pistas privadas: catálogo y audio solo con bearer, validar bytes y MIME',async()=>{
 const token='b'.repeat(64),track={id:'prueba-sonora',title:'Audio de prueba',artist:'QA',durationSeconds:1,bytes:4,mime:'audio/mpeg'};
 const calls=[];const api=createVaultApi(endpoint,{fetchImpl:async(url,opt)=>{
   calls.push({url,auth:opt.headers.Authorization,cache:opt.cache});
   assert.equal(opt.headers.Authorization,'Bearer '+token);
   assert.equal(opt.cache,'no-store');
   if(url.endsWith('/personal-audio'))return new Response(JSON.stringify({tracks:[track]}),{status:200,headers:{'Content-Type':'application/json'}});
   if(url.endsWith('/personal-audio/prueba-sonora'))return new Response(new Uint8Array([0,1,2,3]),{status:200,headers:{'Content-Type':'audio/mpeg'}});
   return new Response(null,{status:404});
 }});
 assert.deepEqual(await api.listPersonalAudio(token),[track]);
 assert.equal((await api.readPersonalAudio(token,track)).size,4);
 await assert.rejects(api.readPersonalAudio(token,{...track,id:'../secret'}));
 await assert.rejects(api.readPersonalAudio(token,{...track,bytes:5}),/incompleto/);
 assert.equal(calls.length,3);
});

test('una fecha privada válida solo se aplica a una bóveda vacía sin perfil previo',()=>{const h=validateHead({revision:0,current:null,previous:null,defaultProfileBirth:'2000-01-02'});assert.equal(h.defaultProfileBirth,'2000-01-02');const snap={format:'frecuencia107',version:2,entries:[],anchor:'',files:[]};assert.equal(initialVaultSnapshot(snap,h).profileBirth,'2000-01-02');assert.equal(initialVaultSnapshot({...snap,profileBirth:'2001-01-03'},h).profileBirth,'2001-01-03');assert.equal(initialVaultSnapshot(snap,{revision:1,defaultProfileBirth:'2000-01-02'}).profileBirth,undefined);assert.equal(validateHead({revision:0,current:null,previous:null,defaultProfileBirth:'2000-02-31'}).defaultProfileBirth,undefined)});
