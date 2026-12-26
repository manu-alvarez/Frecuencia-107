import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PLASMAS,HEPTADS,plasmaFor,MUDRAS} from '../docs/plasma-core.mjs';
test('siete plasmas y puertas según los siete días',()=>{
 assert.deepEqual(PLASMAS.map(x=>x.name),['Dali','Seli','Gamma','Kali','Alpha','Limi','Silio']);
 assert.deepEqual(PLASMAS.map(x=>x.mantra),['OM','HRAM','HRAHA','HRIM','HRAUM','HRUM','HRAIM']);
 assert.equal(PLASMAS[1].gate,291);assert.equal(PLASMAS[1].archetype,'Mano · Avatar');
 assert.equal(HEPTADS.length,52);assert.equal(MUDRAS.length,7);
});
test('calendario heptádico: fecha, 52 semanas y días fuera de ciclo',()=>{
 assert.equal(plasmaFor('2026-12-26').plasma.name,'Silio');
 assert.equal(plasmaFor('2026-12-26').heptad,22);
 assert.equal(plasmaFor('2026-12-26').heptadName,'Autogeneración · Amor');
 assert.equal(plasmaFor('2026-07-26').heptad,1);
 assert.equal(plasmaFor('2027-07-24').heptad,52);
 assert.equal(plasmaFor('2026-07-25').outOfTime,true);assert.equal(plasmaFor('2024-02-29').pause,true);
});
