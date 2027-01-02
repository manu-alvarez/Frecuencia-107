import test from 'node:test';
import assert from 'node:assert/strict';
import {personalDaily} from '../docs/daily-reflection.mjs?v=1.4.2-personal';
const roles=['destino','guia','analogo','antipoda','oculto','arquetipo','psi'];
test('Kin 107 every calendar Kin gives a distinct, deterministic personalized reading',()=>{
 const seen=new Set();
 for(let day=1;day<=260;day++){
  const msg=personalDaily(107,day);
  assert.match(msg.text,/Mano Eléctrica Azul/);
  assert.match(msg.context,new RegExp('Hoy Kin '+day+' '));
  assert.deepEqual(msg,personalDaily(107,day));
  seen.add(msg.text);
 }
 assert.equal(seen.size,260);
});
test('daily readings for 7 independent lenses remain distinct, including actual natal Psi Crono',()=>{
 for(let day=1;day<=260;day++){
  const m=roles.map(role=>personalDaily(107,day,role,'1987-10-07'));
  assert.ok(m.every(Boolean));
  assert.equal(new Set(m.map(x=>x.text)).size,7);
  assert.match(m[1].text,/Mono Eléctrico Azul/);
  assert.match(m[2].text,/Humano Eléctrico Amarillo/);
  assert.match(m[3].text,/Tierra Eléctrica Roja/);
  assert.match(m[4].text,/Mago Espectral Blanco/);
  assert.match(m[5].text,/Avatar/);
  assert.match(m[6].text,/Luna Planetaria Roja/);
 }
});
test('different actual natal profiles cannot inherit Mano 107 text',()=>{
 for(let day=1;day<=260;day++){
  const f4=personalDaily(4,day),f231=personalDaily(231,day),f107=personalDaily(107,day);
  assert.equal(new Set([f4.text,f231.text,f107.text]).size,3);
  assert.doesNotMatch(f4.text,/Mano Eléctrica Azul/);
  assert.doesNotMatch(f231.text,/Mano Eléctrica Azul/);
 }
});
test('actual day zero is a neutral pause, invalid input fails closed; no guessed Psi',()=>{
 assert.match(personalDaily(107,0).text,/fuera de la cuenta/);
 assert.equal(personalDaily(107,null),null);
 assert.equal(personalDaily(999,1),null);
 assert.equal(personalDaily(107,1,'bad'),null);
 assert.equal(personalDaily(107,1,'psi',''),null);
});
test('daily Luna Cristal vs Perro Cósmico distinguish actual seal and tone',()=>{
 const a=personalDaily(107,129),b=personalDaily(107,130);
 assert.notEqual(a.text,b.text);
 assert.notEqual(a.context,b.context);
});
