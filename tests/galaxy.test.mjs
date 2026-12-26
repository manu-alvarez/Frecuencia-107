import {test} from 'node:test';
import assert from 'node:assert/strict';
import {kinInfo} from '../docs/core.mjs';
import {oracle,psiFor,moonDate,nextReturn,personalYear,birthWave,digitRoot,GAP} from '../docs/galaxy-core.mjs';
test('oráculo 107 exacto',()=>assert.deepEqual(Object.fromEntries(Object.entries(oracle(107)).map(([k,v])=>[k,v.kin])),{destino:107,guia:211,analogo:172,antipoda:237,oculto:154}));
test('oráculo general: roles, tonos, colores, complementos',()=>{for(let k=1;k<=260;k++){const o=oracle(k);assert.equal((o.guia.seal-1)%4,(o.destino.seal-1)%4);for(const role of ['guia','analogo','antipoda'])assert.equal(o[role].tone,o.destino.tone);assert.equal(o.oculto.kin+k,261);assert.equal(oracle(o.antipoda.kin).antipoda.kin,k);assert.equal(oracle(o.analogo.kin).analogo.kin,k);assert.equal(oracle(o.oculto.kin).oculto.kin,k)}});
test('Psi Crono y 52 portales',()=>{assert.equal(psiFor('2026-07-26'),1);assert.equal(psiFor('2026-07-25'),0);assert.equal(psiFor('2024-02-29'),psiFor('2024-02-28'));assert.equal(Object.values(GAP).filter(v=>v===3).length,52);assert.equal(GAP[107],3);assert.equal(GAP[105],1)});
test('ciclo, retorno y día fuera de tiempo',()=>{assert.equal(moonDate('2026-07-26').moon,1);assert.equal(moonDate('2026-07-26').day,1);assert.equal(moonDate('2026-07-25').outOfTime,true);assert.equal(nextReturn(107,'2026-12-26',1),'2027-08-28');assert.equal(birthWave('2015-07-19').length,13)});
test('reducción decimal',()=>{assert.deepEqual(digitRoot('107'),[8]);assert.deepEqual(digitRoot('2026-12-26'),[21,3])});

import {matrixCell,toneParts} from '../docs/galaxy-core.mjs';
test('Tzolk’in: exact 13 columns, 20 rows, 52 PAG, mystical column',()=>{
 const cells=Array.from({length:13},(_,c)=>Array.from({length:20},(_,r)=>matrixCell(r+1,c+1))).flat();
 assert.equal(cells.length,260);assert.deepEqual(cells.map(x=>x.kin),Array.from({length:260},(_,i)=>i+1));
 assert.equal(matrixCell(7,6).kin,107);assert.equal(matrixCell(7,6).portal,true);
 assert.equal(cells.filter(x=>x.portal).length,52);assert.equal(cells.filter(x=>x.mystic).length,20);assert.equal(cells.filter(x=>x.mystic&&x.portal).length,0);
 assert.ok(cells.every(x=>x.portal===cells[260-x.kin].portal));assert.equal(matrixCell(20,13).kin,260);
});
test('tone dots and bars use base five; 11 has one dot above two bars',()=>{
 assert.deepEqual(toneParts(11),{dots:1,bars:2});assert.deepEqual(toneParts(13),{dots:3,bars:2});assert.deepEqual(toneParts(5),{dots:0,bars:1});assert.equal(toneParts(0),null);
 assert.ok(Array.from({length:13},(_,i)=>i+1).every(t=>{const p=toneParts(t);return p.dots+p.bars*5===t}));
});
