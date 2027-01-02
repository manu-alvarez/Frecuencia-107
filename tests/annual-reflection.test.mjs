import test from 'node:test';
import assert from 'node:assert/strict';
import {annualReading} from '../docs/annual-reflection.mjs';
test('Kin107 current annual Viento42 with actual inclusive birthday bounds',()=>{
 const r=annualReading('1987-10-07','2027-01-02');
 assert.equal(r.natal.kin,107);assert.equal(r.year.kin,42);assert.equal(r.year.name,'Viento Eléctrico Blanco');
 assert.deepEqual([r.start,r.end,r.next],['2026-10-07','2027-10-06','2027-10-07']);
 assert.match(r.seal,/Comunicar/);assert.match(r.tone,/Servicio y activación/);
 assert.match(r.relationship,/Mano Eléctrica Azul/);assert.match(r.relationship,/Viento Eléctrico Blanco/);
 assert.equal(r.prompts.length,3);assert.equal(new Set(r.prompts).size,3);
});
test('birthday rollover changes transit, no fixed Kin42 after cutoff',()=>{
 const a=annualReading('1987-10-07','2027-10-06'),b=annualReading('1987-10-07','2027-10-07');
 assert.equal(a.year.kin,42);assert.notEqual(b.year.kin,a.year.kin);assert.equal(b.start,'2027-10-07');
});
test('all 260 calculated annual Kins have nonempty seal/tone/natal/practical reading',()=>{
 const found=new Set();
 const start=Date.UTC(1980,0,1);
 for(let i=0;i<366;i++){
  const birth=new Date(start+i*864e5).toISOString().slice(0,10);
  if(birth.endsWith('02-29'))continue;
  const r=annualReading(birth,'2027-12-31');
  assert.ok(r&&r.seal&&r.tone&&r.relationship&&r.prompts.length===3);
  found.add(r.year.kin);
 }
 assert.equal(found.size,260);
});
test('invalid or absent profile never invents annual transit',()=>{
 assert.equal(annualReading('','2027-01-02'),null);assert.equal(annualReading('bad','2027-01-02'),null);
});
