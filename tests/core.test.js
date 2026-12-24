import {test} from 'node:test';import assert from 'node:assert/strict';
import {check,cents,dec,fmt} from '../lib/engine.js';
import {authenticate} from '../lib/auth.js';
import {onRequest as middleware} from '../functions/_middleware.js';
import {parseInvoice} from '../lib/extract.js';
import {api} from '../lib/api.js';
import {mockEnv} from './mock.js';
import {xlsx,csv} from '../public/export.js';
const scope={company:'c',market:'m',supplier:'s'};
const rule={...scope,id:'r',family:'f',effective:'2026-09',created_at:'2026-09-01',seq:1,provider:'Provider One',internalAliases:['P1'],aliases:['A1'],invoiceCategory:'Slot',categories:['Slots'],mode:'royalty',negative:'aggregate',compare:'raw',rate:'7',ggrCurrency:'BRL',minimum:'0',flat:'0',unitRate:'0',checkFx:'yes',quotedFx:'0.78',active:true};
const fx=[{...scope,id:'x',effective:'2026-09',created_at:'2026-09-01',from:'BRL',to:'MYR',rate:'0.78',active:true}];
const make=()=>({...scope,source_currency:'BRL',currency:'MYR',month:'2026-09',data:{internal:[{id:'i',provider:'P1',category:'Slots',ggr:'1000',documentId:'doc1',confirmed:true,note:'page 1'}],invoices:[{id:'v',reference:'001',alias:'A1',category:'Slot',ggr:'1000',rate:'7',fx:'0.78',actual:'54.60',fee:'0',documentId:'doc2',confirmed:true,note:'page 2'}],internalTotal:'1000',invoiceTotal:'54.60',summaryConfirmed:true}});
test('decimal rounding and exact royalty',()=>{assert.equal(fmt(cents(dec('-1.005'))),'-1.01');assert.equal(fmt(cents(dec('1.005'))),'1.01');let c=check(make(),[rule],fx);assert.equal(c.expected,'54.60');assert.equal(c.complete,true)});
test('wrong GGR, rate, FX, fee, evidence, duplicate and totals cannot approve',()=>{
 for(let [field,v] of Object.entries({ggr:'1001',rate:'8',fx:'0.79',fee:'1',actual:'55',confirmed:false,note:'',documentId:'',category:'Other'})){let b=make();b.data.invoices[0][field]=v;assert.equal(check(b,[rule],fx).complete,false,field)}
 let b=make();b.data.invoices.push({...b.data.invoices[0],id:'v2'});b.data.invoiceTotal='109.20';assert.equal(check(b,[rule],fx).complete,false);
 b=make();b.data.internalTotal='999';assert.equal(check(b,[rule],fx).complete,false);
 assert.equal(check(make(),[rule],[]).complete,false);
});
test('effective date and renamed aliases, ambiguity, disabled rate',()=>{
 let next={...rule,id:'r2',effective:'2026-10',rate:'9',aliases:['NEW']};let b=make();assert.equal(check(b,[next,rule],fx).complete,true);b.month='2026-10';assert.equal(check(b,[next,rule],fx).complete,false);
 assert.equal(check(make(),[rule,{...rule,id:'other',family:'other'}],fx).complete,false);
});
test('negative GGR signed vs floor, minimum, additional unit fee and fixed service',()=>{
 let b=make();b.data.internal[0].ggr='-1000';b.data.internalTotal='-1000';Object.assign(b.data.invoices[0],{ggr:'-1000',actual:'0.00'});b.data.invoiceTotal='0';assert.equal(check(b,[rule],fx).complete,true);assert.equal(check(b,[{...rule,negative:'signed'}],fx).expected,'-54.60');
 b=make();b.data.invoices[0].actual='70';b.data.invoiceTotal='70';assert.equal(check(b,[{...rule,mode:'minimum',minimum:'70'}],fx).complete,true);
 b=make();Object.assign(b.data.invoices[0],{actual:'59.60',fee:'5',quantity:'10',quantityEvidence:'internal counter'});b.data.invoiceTotal='59.60';assert.equal(check(b,[{...rule,unitRate:'.5'.replace(/^\./,'0.')}],fx).complete,true);b.data.invoices[0].quantityEvidence='';assert.equal(check(b,[{...rule,unitRate:'0.5'}],fx).complete,false);
 b=make();b.data.internal=[];b.data.internalTotal='0';Object.assign(b.data.invoices[0],{ggr:'',rate:'',actual:'25'});b.data.invoiceTotal='25';assert.equal(check(b,[{...rule,mode:'fixed',fixed:'25'}],[]).complete,true);
});
test('split categories and duplicate provider aliases',()=>{
 let b=make();b.data.internal.push({id:'i2',provider:'Provider One',category:'Crash',ggr:'-100',documentId:'doc1',confirmed:true,note:'detail'});b.data.internalTotal='900';Object.assign(b.data.invoices[0],{ggr:'900',actual:'49.14'});b.data.invoiceTotal='49.14';assert.equal(check(b,[{...rule,categories:['Slots','Crash']}],fx).complete,true);
 b.data.internal[1].category='Slots';assert.equal(check(b,[rule],fx).complete,false);
});
test('PDF summary parser handles range and not guess detail',()=>{
 let p=parseInvoice(['Invoice No # GINV-1\nINV-101 A1 EUR 7% 54.60\nINV-102 B2 MYR 9%-14% 100.00\nSubtotal Payable (RM) 154.60','INV-101 @ Total W/L 0.7800000000 1000.00 7.0000 0.00']);
 assert.equal(p.rows.length,2);assert.equal(p.total,'154.60');assert.equal(p.rows[1].rate,'');assert.equal(p.rows[1].ggr,'');assert.equal(p.rows[0].ggr,'1000.00');
});
test('CSV formula mitigation and XLSX ZIP format',async()=>{assert.match(csv([['=SUM(1,2)','-1.23']]),/="'|"'=SUM/);assert.equal(new Uint8Array(await xlsx([['a','b'],['x',1]]).arrayBuffer())[0],80)});
test('JWT signature, audience, allowlist, expiration, origin and fail closed',async()=>{
 let issuer='https://unit.cloudflareaccess.com',env={ACCESS_TEAM_DOMAIN:issuer,ACCESS_AUD:'aud',ALLOWED_EMAILS:'checker@example.org'};
 let key=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 let jwk=await crypto.subtle.exportKey('jwk',key.publicKey);jwk.kid='key';
 const orig=globalThis.fetch;globalThis.fetch=async()=>Response.json({keys:[jwk]});
 let now=Math.floor(Date.now()/1000);let claims={iss:issuer,aud:['aud'],iat:now,exp:now+60,email:'checker@example.org'};
 async function token(c=claims){let h=Buffer.from(JSON.stringify({alg:'RS256',kid:'key'})).toString('base64url'),p=Buffer.from(JSON.stringify(c)).toString('base64url'),sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,new TextEncoder().encode(h+'.'+p));return h+'.'+p+'.'+Buffer.from(sig).toString('base64url')}
 const req=t=>new Request('https://ledger.example/api/session',{headers:{'Cf-Access-Jwt-Assertion':t}});
 try{
  let t=await token();assert.equal(await authenticate(req(t),env),'checker@example.org');
  await assert.rejects(authenticate(req(t.slice(0,-3)+'AAA'),env));
  for(let c of [{...claims,aud:['other']},{...claims,exp:now-1},{...claims,email:'other@example.org'},{...claims,iss:'https://else.cloudflareaccess.com'}])await assert.rejects(authenticate(req(await token(c)),env));
  await assert.rejects(authenticate(new Request('https://ledger.example'),env));
  let called=false,ctx={request:new Request('https://ledger.example/api/save',{method:'POST',headers:{'Cf-Access-Jwt-Assertion':t,Origin:'https://attacker.example'}}),env,data:{},next:()=>{called=true;return new Response('ok')}};assert.equal((await middleware(ctx)).status,403);assert.equal(called,false);
  assert.equal((await middleware({...ctx,env:{}})).status,401);
 }finally{globalThis.fetch=orig}
});
test('D1/R2 API workflow, duplicate, audit, stale revision, upload validation, approval, backup',async()=>{
 let env=mockEnv();
 const call=async(path,method='GET',data)=>{let isForm=data instanceof FormData;let req=new Request('https://ledger.example/api/'+path,{method,body:data===undefined?undefined:isForm?data:JSON.stringify(data),headers:!isForm&&data!==undefined?{'Content-Type':'application/json'}:{}});let r=await api({request:req,env,data:{actor:'checker@example.org'}});return {status:r.status,data:r.headers.get('content-type')?.includes('json')?await r.json():await r.arrayBuffer()}};
 let ids={};for(let k of ['company','market','supplier']){let r=await call('master','POST',{kind:k,name:k});assert.equal(r.status,200);ids[k]=r.data.id}
 let rs=await call('rules','POST',{...rule,...ids,family:undefined,contractNote:'signed contract'});assert.equal(rs.status,200);
 let fs=await call('fx','POST',{...fx[0],...ids,source:'approved rate'});assert.equal(fs.status,200);
 let params={...ids,month:'2026-09',reference:'TEST-1',currency:'MYR',source_currency:'BRL'};
 let b=await call('batches','POST',params);assert.equal(b.status,201);let id=b.data.id;let path='batches/'+id;assert.equal((await call('batches','POST',params)).status,409);
 function file(role,body='%PDF-1.7\n'+role,type='application/pdf'){let f=new FormData();f.set('role',role);f.set('file',new Blob([body],{type}),'source.pdf');return f}
 let d1=await call(path+'/documents','POST',file('internal')),d2=await call(path+'/documents','POST',file('invoice'));assert.equal(d1.status,201);assert.equal(d2.status,201);assert.equal((await call(path+'/documents','POST',file('invoice'))).status,409);assert.equal((await call(path+'/documents','POST',file('invoice','<html>'))).status,400);
 assert.equal((await call(path+'/documents/'+d1.data.id)).status,200);
 let other=await call('batches','POST',{...params,reference:'OTHER'});assert.equal((await call('batches/'+other.data.id+'/documents/'+d1.data.id)).status,404);
 let data=make().data;data.internal[0].documentId=d1.data.id;data.invoices[0].documentId=d2.data.id;data.summaryNote='Original page 1';
 let wrong=structuredClone(data);wrong.invoices[0].documentId=d1.data.id;assert.equal((await call(path+'/check','POST',{revision:1,data:wrong})).status,400);
 let checked=await call(path+'/check','POST',{revision:1,data});assert.equal(checked.status,200);assert.equal(checked.data.status,'Ready');assert.equal((await call(path+'/save','POST',{revision:1,data})).status,409);
 let approved=await call(path+'/decision','POST',{revision:2,action:'approve',note:'Checked'});assert.equal(approved.data.status,'Approved');assert.equal((await call(path+'/save','POST',{revision:3,data})).status,409);
 let reopened=await call(path+'/decision','POST',{revision:3,action:'reopen',note:'Recheck'});assert.equal(reopened.data.status,'Draft');assert.equal(reopened.data.data.check,undefined);
 let backup=await call('backup');assert.ok(backup.data.revisions.length>=4);assert.equal(backup.data.documents.length,2);assert.ok(backup.data.audit.length>=9);
});
test('AI extraction requires explicit consent and sends only requested document via server',async()=>{
 let env=mockEnv();env.OPENAI_API_KEY='test-key';env.OPENAI_MODEL='test-model';
 let sql=env.sql;for(let [id,kind] of [['c','company'],['m','market'],['s','supplier']])sql.prepare('INSERT INTO masters(id,kind,name) VALUES(?,?,?)').run(id,kind,kind);
 sql.prepare("INSERT INTO batches(id,company,market,supplier,month,reference,currency,source_currency,data,actor) VALUES('b','c','m','s','2026-09','ref','MYR','BRL','{}','qa')").run();
 sql.prepare("INSERT INTO documents(id,batch_id,sha,name,mime,size,role,obj_key,actor) VALUES('d','b','hash','doc.png','image/png',12,'internal','private/b/d','qa')").run();
 await env.STORAGE.put('private/b/d',new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]).buffer);
 let orig=globalThis.fetch,calls=0;
 globalThis.fetch=async(url,o)=>{calls++;assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(o.headers.Authorization,'Bearer test-key');let body=JSON.parse(o.body);assert.equal(body.store,false);assert.equal(body.input[0].content[1].type,'input_image');assert.match(body.input[0].content[1].image_url,/^data:image\/png;base64,/);return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({rows:[{provider:'P1',category:'Slot',ggr:'1000',note:'page 1'}],total:'1000'})}]}],usage:{total_tokens:100}})};
 const call=async consent=>api({request:new Request('https://example.test/api/batches/b/documents/d/extract',{method:'POST',body:JSON.stringify({consent})}),env,data:{actor:'qa'}});
 try{assert.equal((await call(false)).status,400);assert.equal(calls,0);let r=await call(true);assert.equal(r.status,200);assert.equal((await r.json()).rows[0].ggr,'1000');assert.equal(calls,1)}finally{globalThis.fetch=orig}
});

test('blank optional invoice fee does not break reconciliation; required amounts remain strict',()=>{
 for(const [ggr,rate,actual] of [['521.60','8','32.55'],['45661.51','7','2493.12']]){
  let b=make();b.data.internal[0].ggr=ggr;b.data.internalTotal=ggr;Object.assign(b.data.invoices[0],{ggr,rate,actual,fee:''});b.data.invoiceTotal=actual;
  let r={...rule,rate};let c=check(b,[r],fx);assert.equal(c.complete,true);assert.equal(c.expected,actual);
  assert.equal(check(b,[{...r,flat:'1'}],fx).complete,false);
  b.data.invoices[0].actual='';assert.equal(check(b,[r],fx).complete,false);
 }
});

test('automatic matching separates source review from financial discrepancies',()=>{
 let b=make();b.data.internal[0].confirmed=false;b.data.invoices[0].confirmed=false;b.data.summaryConfirmed=false;
 let c=check(b,[rule],fx);assert.equal(c.results[0].status,'Auto matched');assert.equal(c.matched,1);assert.equal(c.verified,0);assert.equal(c.complete,false);assert.equal(c.summaryChecksPassed,true);assert.equal(c.errors.length,0);
 b.data.invoices[0].actual='55';c=check(b,[rule],fx);assert.equal(c.results[0].status,'Discrepancy');assert.equal(c.summaryChecksPassed,false);
 b=make();b.data.invoices[0].documentId='';assert.equal(check(b,[rule],fx).results[0].status,'Review required');
});
test('invoice-based service uses approved FX and never independently verifies variable charge',()=>{let b=make();b.data.internal=[];b.data.internalTotal='0';Object.assign(b.data.invoices[0],{ggr:'515.14',fx:'4.65',actual:'2395.40'});b.data.invoiceTotal='2395.40';let r={...rule,mode:'service',ggrCurrency:'EUR',fixed:'0'};let rates=[{...fx[0],from:'EUR',rate:'4.65'}];let c=check(b,[r],rates);assert.equal(c.expected,'2395.40');assert.equal(c.autoMatched,1);assert.equal(c.complete,false);assert.equal(check(b,[{...r,fixed:'515.14'}],rates).complete,true);assert.equal(check(b,[{...r,fixed:'500'}],rates).results[0].status,'Discrepancy');});
test('invoice-based premium fee remains unverified',()=>{let b=make();Object.assign(b.data.invoices[0],{fee:'5',actual:'59.60'});b.data.invoiceTotal='59.60';let c=check(b,[{...rule,mode:'invoiceFee'}],fx);assert.equal(c.expected,'59.60');assert.equal(c.autoMatched,1);assert.equal(c.complete,false);});
test('cross currency royalty uses provider FX and stage rounding',()=>{let b=make();Object.assign(b.data.invoices[0],{ggr:'200.00',fx:'4',actual:'56.00'});b.data.invoiceTotal='56.00';let rates=[...fx,{...fx[0],id:'a',from:'BRL',to:'USD',rate:'0.2'},{...fx[0],id:'b',from:'USD',to:'MYR',rate:'5'},{...fx[0],id:'c',provider:'Provider One',from:'USD',to:'MYR',rate:'4'}];let r={...rule,ggrCurrency:'USD',currencyPath:'via',roundGgr:'yes',roundRoyalty:'yes',quotedFx:'4'};assert.equal(check(b,[r],rates).complete,true);assert.equal(check(b,[r],fx).complete,false)});
