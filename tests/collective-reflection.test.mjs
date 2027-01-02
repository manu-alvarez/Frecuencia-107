import test from 'node:test';
import assert from 'node:assert/strict';
import {collectiveReading} from '../docs/annual-reflection.mjs';
test('actual collective 229 bounds and natal107 + annual42 specific relation',()=>{
 const r=collectiveReading('1987-10-07','2027-01-02');
 assert.equal(r.collective.kin,229);assert.equal(r.collective.name,'Luna Galáctica Roja');
 assert.deepEqual([r.start,r.end,r.next],['2026-07-26','2027-07-25','2027-07-26']);
 assert.equal(r.natal.kin,107);assert.equal(r.year.kin,42);
 assert.match(r.relationship,/Mano Eléctrica Azul/);assert.match(r.relationship,/Viento Eléctrico Blanco/);assert.match(r.relationship,/Luna Galáctica Roja/);
 assert.equal(r.prompts.length,3);assert.match(r.tone,/Integridad/);
});
test('July 25 remains prior cycle, July26 flips; no invented birth',()=>{
 const a=collectiveReading('','2027-07-25'),b=collectiveReading('','2027-07-26');
 assert.equal(a.collective.kin,229);assert.equal(a.relationship,null);assert.notEqual(b.collective.kin,229);assert.equal(b.start,'2027-07-26');
 assert.equal(collectiveReading('','bad'),null);
});
test('other natal profile changes specific triple relationship; leap day retains collective',()=>{
 const a=collectiveReading('1987-10-07','2027-01-02'),b=collectiveReading('1992-01-01','2027-01-02');
 assert.notEqual(a.relationship,b.relationship);assert.equal(a.collective.kin,b.collective.kin);
 assert.ok(collectiveReading('','2028-02-29').collective);
});
