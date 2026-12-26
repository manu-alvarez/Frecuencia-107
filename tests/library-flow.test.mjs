import test from 'node:test';
import assert from 'node:assert/strict';
import {uploadLibraryFile,readLibraryFile,commitLibrary} from '../docs/library.mjs';
import {LIB_CHUNK,hashBytes,emptyLibrary,deriveFileKey,sealManifest,openManifest} from '../docs/library-core.mjs';
const phrase='test phrase for library flow only';
const mock=()=>{let current=emptyLibrary(),encrypted=null,chunks=new Map(),failOnce=false;
 const session={
  fileKey:id=>deriveFileKey(phrase,id),put:async(id,i,b,h)=>{assert.equal(await hashBytes(b),h);chunks.set(id+':'+i,b.slice())},
  get:async(id,i,h)=>{const b=chunks.get(id+':'+i);assert.equal(await hashBytes(b),h);return b.slice()},
  head:async()=>({revision:current.revision,manifest:encrypted?{bytes:encrypted.length,sha256:await hashBytes(encrypted)}:null,icloudBackup:'pending'}),
  manifest:async()=>encrypted?.slice()||null,open:b=>openManifest(b,phrase),seal:v=>sealManifest(v,phrase),
  write:async(b,r)=>{if(failOnce){failOnce=false;current={...current,revision:current.revision+1};encrypted=await sealManifest(current,phrase);throw Object.assign(Error('revisión más reciente'),{status:409})}assert.equal(r,current.revision);const v=await openManifest(b,phrase);assert.equal(v.revision,r+1);current=v;encrypted=b.slice();return {revision:current.revision}},
  conflict:()=>{failOnce=true},stored:()=>current,raw:()=>chunks
 };return session};
test('upload and read an independent real multipart synthetic file, no plaintext remote',async()=>{
 const x=mock(),payload=new Uint8Array(LIB_CHUNK+19);for(let i=0;i<payload.length;i+=1389)payload[i]=i%255;
 const file=Object.assign(new Blob([payload],{type:'application/octet-stream'}),{name:'synthetic.bin'});
 let sent=0;const item=await uploadLibraryFile(x,file,{onProgress:n=>sent=n});
 assert.equal(sent,payload.length);assert.equal(item.hashes.length,2);assert.equal(x.raw().size,2);assert.equal(x.raw().get(item.id+':0').length,LIB_CHUNK+28);assert.notDeepEqual(x.raw().get(item.id+':0').slice(0,40),payload.slice(0,40));
 x.conflict();const revision=await commitLibrary(x,items=>[...items,item]);assert.equal(revision.revision,2);assert.equal(x.stored().items[0].name,'synthetic.bin');
 const b=await readLibraryFile(x,item);assert.deepEqual(new Uint8Array(await b.arrayBuffer()),payload);
 const collection=[];let closed=false;await readLibraryFile(x,item,{writer:{write:async b=>collection.push(b.slice()),close:async()=>{closed=true},abort:async()=>{}}});
 assert.equal(closed,true);assert.equal(collection.length,2);assert.deepEqual(collection[1],payload.slice(LIB_CHUNK));
 let rejected=false;const bad={...x,get:async(id,i,h)=>{const b=await x.get(id,i,h);b[0]^=1;return b}};await assert.rejects(readLibraryFile(bad,item),/modificado/);
 await assert.rejects(readLibraryFile(x,item,{offlineOnly:true}),/sin conexión/);
});
