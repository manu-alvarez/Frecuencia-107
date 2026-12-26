import test from "node:test";
import assert from "node:assert/strict";
import {newEntry,backup,validateBackup,decryptBackup,encryptBackup,to64,from64,attachmentKey,MAX_ATTACHMENT_BYTES} from "../docs/core.mjs";
const bytes=new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
const meta={id:"test-image",name:"Prueba.png",type:"image/png",size:bytes.length};
const entry=newEntry({attachments:[meta],date:"2026-12-26",category:"creacion"});
const files=[{entryId:entry.id,id:meta.id,data:to64(bytes)}];
test("Adjunto solo: título automático y suma en copia v2",()=>{
 assert.equal(entry.title,meta.name);
 assert.equal(attachmentKey(entry.id,meta.id),entry.id+"/"+meta.id);
 const recovered=validateBackup(backup([entry],"",files));
 assert.deepEqual(recovered.entries,[entry]);
 assert.deepEqual([...from64(recovered.files[0].data)],[...bytes]);
});
test("Copias sin adjuntos v1 y metadatos locales v2",()=>{
 const e=newEntry({title:"Mi recuerdo"});
 assert.deepEqual(validateBackup(backup([e],"ancla")),{entries:[e],anchor:"ancla"});
 assert.deepEqual(validateBackup(backup([entry],"ancla",[]),{metadataOnly:true}),{entries:[entry],anchor:"ancla"});
});
test("La copia rechaza archivos ajenos, incompletos, duplicados o de tamaño excesivo",()=>{
 assert.throws(()=>validateBackup(backup([entry],"",[])),/todos los archivos/);
 assert.throws(()=>validateBackup(backup([entry],"",[{...files[0],entryId:"otro"}])),/inválido/);
 assert.throws(()=>validateBackup(backup([entry],"",[{...files[0],data:to64(new Uint8Array([1]))}])),/inválido/);
 assert.throws(()=>validateBackup(backup([{...entry,attachments:[meta,meta]}],"",files)),/duplicado/);
 assert.throws(()=>validateBackup(backup([{...entry,attachments:[{...meta,size:MAX_ATTACHMENT_BYTES+1}]}],"",files)),/grande/);
});
test("Cifrado v2 conserva los bytes adjuntos",async()=>{
 const raw=backup([entry],"ancla",files);
 const encrypted=await encryptBackup(raw,"mi-copia-segura-107");
 assert.ok(!JSON.stringify(encrypted).includes("Prueba.png"));
 const restored=await decryptBackup(encrypted,"mi-copia-segura-107");
 assert.deepEqual(restored,{entries:[entry],anchor:"ancla",files});
 await assert.rejects(decryptBackup(encrypted,"no-es-la-contraseña"));
});
