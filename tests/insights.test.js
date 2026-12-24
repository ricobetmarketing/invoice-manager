import {test} from 'node:test';import assert from 'node:assert/strict';import {historicalRows,lineInsights} from '../public/insights.js';
const b={id:'s',month:'2026-09',company:'c',market:'m',supplier:'s',currency:'MYR',source_currency:'BRL',data:{internal:[{provider:'PP',category:'Live Casino',ggr:'7872'}]}};
const a={...b,id:'a',month:'2026-08',data:{internal:[{provider:'PP',category:'Live Casino',ggr:'6514.07'}]}};
test('history isolated by period and scope',()=>{let h=historicalRows(b,[a,b]);assert.equal(h.rows[0].before,6514.07);assert.equal(h.rows[0].verified,false);assert.equal(historicalRows(b,[{...a,market:'other'}]).month,null);assert.equal(historicalRows(b,[a,{...a,id:'a2'}]).ambiguous,true)});
test('rounding and implied rate diagnostic only',()=>{let x=lineInsights({diff:'-0.01',ggrDiff:'0'},{ggr:'2927.98',rate:'11',actual:'1335.33',fee:'0'});assert.ok(x.some(t=>t.includes('not waived')));assert.ok(x.some(t=>t.includes('not an approved rate')))});
