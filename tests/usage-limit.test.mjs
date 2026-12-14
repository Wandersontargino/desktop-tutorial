// Filtro anti-abuso — limite de 3 análises por mês por cadastro (limite
// "mole", em localStorage). Testes com armazenamento em memória.
import test from 'node:test';
import assert from 'node:assert/strict';
import {usageThisMonth,recordAnalysis,USAGE_LIMIT_MONTHLY,USAGE_LIMIT_KEY} from '../lib/usage-limit.ts';

function storage(){
 const map=new Map();
 return {getItem:(k)=>map.get(k)??null,setItem:(k,v)=>{map.set(k,v);},dump:()=>map.get(USAGE_LIMIT_KEY)};
}
const dec=new Date('2026-12-14T12:00:00');
const jan=new Date('2027-01-05T12:00:00');

test('limite: 3 análises por mês; a 4ª bloqueia; virando o mês, zera',()=>{
 assert.equal(USAGE_LIMIT_MONTHLY,3);
 const s=storage();
 assert.deepEqual(usageThisMonth(s,dec),{month:'2026-12',count:0,remaining:3,blocked:false});
 recordAnalysis(s,dec);recordAnalysis(s,dec);
 assert.deepEqual(usageThisMonth(s,dec),{month:'2026-12',count:2,remaining:1,blocked:false});
 const third=recordAnalysis(s,dec);
 assert.equal(third.blocked,true);
 assert.equal(third.remaining,0);
 assert.equal(usageThisMonth(s,dec).blocked,true);
 assert.deepEqual(usageThisMonth(s,jan),{month:'2027-01',count:0,remaining:3,blocked:false});
});

test('limite: dado corrompido ou armazenamento quebrado não bloqueia o visitante (fail open)',()=>{
 const s=storage();
 s.setItem(USAGE_LIMIT_KEY,'{não-json');
 assert.equal(usageThisMonth(s,dec).blocked,false);
 assert.equal(recordAnalysis(s,dec).count,1);
 const broken={getItem:()=>{throw new Error('sem storage');},setItem:()=>{throw new Error('sem storage');}};
 assert.equal(usageThisMonth(broken,dec).blocked,false);
 assert.equal(recordAnalysis(broken,dec).count,1);
});
