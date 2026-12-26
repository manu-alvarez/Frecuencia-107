import {test} from 'node:test';
import assert from 'node:assert/strict';
import {kinInfo} from '../docs/core.mjs';
import {oracle,psiFor,moonDate,nextReturn,personalYear,birthWave,digitRoot,GAP} from '../docs/galaxy-core.mjs';
test('oráculo 107 exacto',()=>assert.deepEqual(Object.fromEntries(Object.entries(oracle(107)).map(([k,v])=>[k,v.kin])),{destino:107,guia:211,analogo:172,antipoda:237,oculto:154}));
test('oráculo general: roles, tonos, colores, complementos',()=>{for(let k=1;k<=260;k++){const o=oracle(k);assert.equal((o.guia.seal-1)%4,(o.destino.seal-1)%4);for(const role of ['guia','analogo','antipoda'])assert.equal(o[role].tone,o.destino.tone);assert.equal(o.oculto.kin+k,261);assert.equal(oracle(o.antipoda.kin).antipoda.kin,k);assert.equal(oracle(o.analogo.kin).analogo.kin,k);assert.equal(oracle(o.oculto.kin).oculto.kin,k)}});
test('Psi Crono y 52 portales',()=>{assert.equal(psiFor('2026-07-26'),1);assert.equal(psiFor('2026-07-25'),0);assert.equal(psiFor('2024-02-29'),psiFor('2024-02-28'));assert.equal(Object.values(GAP).filter(v=>v===3).length,52);assert.equal(GAP[107],3);assert.equal(GAP[105],1)});
test('ciclo, retorno y día fuera de tiempo',()=>{assert.equal(moonDate('2026-07-26').moon,1);assert.equal(moonDate('2026-07-26').day,1);assert.equal(moonDate('2026-07-25').outOfTime,true);assert.equal(nextReturn(107,'2026-12-26',1),'2027-08-28');assert.equal(birthWave('2015-07-19').length,13)});
test('reducción decimal',()=>{assert.deepEqual(digitRoot('107'),[8]);assert.deepEqual(digitRoot('2026-12-26'),[21,3])});
