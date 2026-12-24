// Monetary arithmetic uses rational BigInts, with half-away-from-zero rounding.
const D=/^[+-]?\d{1,16}(?:\.\d{1,12})?$/;
export const norm=x=>String(x??'').trim().toUpperCase();
export const dec=x=>{let s=String(x??'').trim();if(!D.test(s))throw Error('Invalid decimal: '+s);let [a,b='']=s.replace(/^[+-]/,'').split('.');return [BigInt((s.startsWith('-')?'-':'')+a+b),10n**BigInt(b.length)]};
const add=(a,b)=>[a[0]*b[1]+b[0]*a[1],a[1]*b[1]];
const mul=(a,b)=>[a[0]*b[0],a[1]*b[1]];
const neg=a=>[-a[0],a[1]];
const max=(a,b)=>a[0]*b[1]>=b[0]*a[1]?a:b;
const Z=dec('0');
export function cents(a){let n=a[0]*100n,d=a[1],abs=n<0n?-n:n;return (n<0n?-1n:1n)*((abs*2n+d)/(2n*d))}
export function fmt(n){let x=n<0n?-n:n;return (n<0n?'-':'')+(x/100n)+'.'+String(x%100n).padStart(2,'0')}
const eq=(a,b)=>a[0]*b[1]===b[0]*a[1];
const abs=n=>n<0n?-n:n;
const same=(a,b)=>norm(a)===norm(b);
function latest(items,predicate,month){let hits=items.filter(x=>x.effective<=month&&predicate(x)).sort((a,b)=>b.effective.localeCompare(a.effective)||String(b.created_at).localeCompare(String(a.created_at))||Number(b.seq??0)-Number(a.seq??0));return hits[0]}
export function check(batch,rules,fx){
 let data=batch.data, results=[], used=new Set(), errors=[], internal=data.internal||[], invoices=data.invoices||[];
 let actualTotal=0n, expectedTotal=0n, complete=true;
 const evidenceWarnings=[];
 const scope=r=>r.company===batch.company&&r.market===batch.market&&r.supplier===batch.supplier;
 const factor=(from,to,provider)=>{if(!from||!to)throw Error('Missing currency');if(same(from,to))return {rate:'1',id:'identity'};let eligible=x=>scope(x)&&same(x.from,from)&&same(x.to,to);let f=(provider&&latest(fx,x=>eligible(x)&&same(x.provider,provider),batch.month))||latest(fx,x=>eligible(x)&&!x.provider,batch.month);if(!f||f.active===false)throw Error('Missing approved FX '+from+' → '+to);if(dec(f.rate)[0]<=0n)throw Error('FX must be positive');return f};
 const duplicateIntern=new Set(), seen=new Set(), lineIds=new Set();
 for(let i of internal){let k=norm(i.provider)+'|'+norm(i.category);if(seen.has(k))duplicateIntern.add(k);seen.add(k);}
 if(duplicateIntern.size)errors.push('Duplicate internal provider/category rows; consolidate or remove repeats.');
 for(let inv of invoices){
  let res={id:inv.id,alias:inv.alias,category:inv.category,reference:inv.reference,actual:inv.actual,issues:[],evidenceWarnings:[],status:'Review required'};
  let matched=[];
  try{
   if(lineIds.has(inv.id))throw Error('Duplicate invoice row ID');lineIds.add(inv.id);
   if(!inv.reference?.trim())res.issues.push('Missing invoice component reference');
   if(!String(inv.actual??'').trim())throw Error('Missing actual payable');
   let actual=cents(dec(inv.actual));actualTotal+=actual;
   let families=[...new Set(rules.filter(x=>scope(x)&&x.effective<=batch.month).map(x=>x.family))];
   let candidates=families.map(f=>latest(rules,x=>x.family===f&&scope(x),batch.month)).filter(r=>r.active!==false&&same(r.invoiceCategory,inv.category)&&r.aliases.some(a=>same(a,inv.alias)));
   if(candidates.length!==1)throw Error(candidates.length?'Ambiguous alias/rule':'No configured provider/category rule');
   let r=candidates[0];
   if(!r||r.active===false||!r.aliases.some(a=>same(a,inv.alias))||!same(r.invoiceCategory,inv.category))throw Error('Rule disabled or alias/category no longer valid');
   res.provider=r.provider;res.ruleId=r.id;res.rate=r.rate;res.rule=r;
   if(!inv.documentId||!inv.note?.trim())res.issues.push('Missing invoice source reference');
   else if(!inv.confirmed)res.evidenceWarnings.push('Invoice source not manually verified');
   let expected=Z;
   if(!['fixed','service'].includes(r.mode)){
    matched=internal.filter(i=>[r.provider,...(r.internalAliases||[])].some(a=>same(a,i.provider))&&r.categories.some(c=>same(c,i.category)));
    for(let category of r.categories){let n=matched.filter(i=>same(i.category,category)).length;if(!n)res.issues.push('Missing internal category: '+category);if(n>1)res.issues.push('Duplicate internal category allocation: '+category);}
    if(!matched.length)throw Error('No internal GGR');
    let base=Z,raw=Z;
    for(let i of matched){
     if(used.has(i.id))res.issues.push('Internal GGR allocated more than once');
     used.add(i.id);
     if(!i.documentId||!i.note?.trim()||i.exclude)res.issues.push('Internal source missing or excluded');
     else if(!i.confirmed&&!res.evidenceWarnings.includes('Internal source not manually verified'))res.evidenceWarnings.push('Internal source not manually verified');
     let g=dec(i.ggr);raw=add(raw,g);base=add(base,r.negative==='perCategory'?max(Z,g):g);
    }
    if(r.negative==='aggregate')base=max(Z,base);
    let ggrFx=factor(batch.source_currency,r.ggrCurrency,r.provider), payFx=factor(r.currencyPath==='via'?r.ggrCurrency:batch.source_currency,batch.currency,r.provider);
    res.fxGgr=ggrFx;res.fxPay=payFx;res.ourGgr=fmt(cents(raw));
    let comparable=mul(r.compare==='billable'?base:raw,dec(ggrFx.rate));
    res.expectedGgr=fmt(cents(comparable));
    if(!String(inv.ggr??'').trim())throw Error('Missing invoice GGR');
    let gdiff=cents(dec(inv.ggr))-cents(comparable);res.ggrDiff=fmt(gdiff);if(abs(gdiff)>0n)res.issues.push('GGR mismatch');
    if(!String(inv.rate??'').trim())throw Error('Missing invoice royalty rate');
    if(!eq(dec(inv.rate),dec(r.rate)))res.issues.push('Royalty mismatch');
    // Explicit quoted FX factor is contract-defined (not inferred from invoice labels).
    if(r.checkFx==='yes'){if(!eq(dec(inv.fx),dec(r.quotedFx)))res.issues.push('Quoted FX mismatch')}
    let royaltyBase=r.currencyPath==='via'?mul(base,dec(ggrFx.rate)):base;
    if(r.roundGgr==='yes')royaltyBase=dec(fmt(cents(royaltyBase)));
    let royalty=mul(royaltyBase,mul(dec(r.rate),dec('0.01')));
    if(r.roundRoyalty==='yes')royalty=dec(fmt(cents(royalty)));
    expected=mul(royalty,dec(payFx.rate));
    if(r.mode==='minimum')expected=max(expected,dec(r.minimum));
   }else if(r.mode==='service'){
    let service=dec(inv.ggr);if(service[0]<0n)throw Error('Negative service charge');
    let approved=factor(r.ggrCurrency,batch.currency,r.provider);res.fxPay=approved;
    if(!eq(dec(inv.fx),dec(approved.rate)))res.issues.push('Quoted FX mismatch');
    if(r.fixed!=='0'&&!eq(service,dec(r.fixed)))res.issues.push('Service amount mismatch');
    expected=mul(service,dec(approved.rate));
    if(r.fixed==='0')res.evidenceWarnings.push('Invoice-based variable service charge; not independently validated');
   }else{expected=dec(r.fixed);if(!inv.note?.trim())res.issues.push('Fixed service evidence note required')}
   let fee=dec(r.flat||'0');
   if(r.mode==='invoiceFee'){fee=dec(inv.fee);if(fee[0]<0n)throw Error('Negative additional fee requires review');res.evidenceWarnings.push('Invoice-based additional fee; not independently validated');}
   if(dec(r.unitRate||'0')[0]!==0n){if(!inv.quantityEvidence?.trim())res.issues.push('Missing independent quantity evidence');let q=dec(inv.quantity);if(q[0]<0n)throw Error('Negative independent quantity');let unitFee=mul(q,dec(r.unitRate));if(r.unitCurrency){let f=factor(r.unitCurrency,batch.currency,r.provider);res.fxFee=f;unitFee=mul(unitFee,dec(f.rate));}fee=add(fee,unitFee)}
   res.expectedFee=fmt(cents(fee));
   if(String(inv.fee??'').trim()===''){if(cents(fee)!==0n)res.issues.push('Missing billed additional fee');}else if(cents(dec(inv.fee))!==cents(fee))res.issues.push('Extra fee mismatch');
   expected=add(expected,fee);let exp=cents(expected);expectedTotal+=exp;res.expected=fmt(exp);res.diff=fmt(actual-exp);
   if(abs(actual-exp)>0n)res.issues.push('Payable mismatch');
   if(abs(actual-exp)===1n)res.diagnostic='One-cent difference: inspect rounding sequence; no automatic waiver.';
   if(res.issues.includes('GGR mismatch'))res.diagnostic='Compare billing period, category allocation and independently approved GGR FX before changing the rule.';
   if(r.mode==='invoiceFee')res.diagnostic=(res.diagnostic?res.diagnostic+' ':'')+'Additional fee is copied from supplier evidence, not independently calculated.';
   res.status=res.issues.some(x=>['GGR mismatch','Royalty mismatch','Quoted FX mismatch','Extra fee mismatch','Payable mismatch','Service amount mismatch'].includes(x))?'Discrepancy':res.issues.length?'Review required':res.evidenceWarnings.length?'Auto matched':'Matched';
  }catch(e){res.issues.push(e.message);complete=false}
  if(res.status!=='Matched')complete=false;
  results.push(res);
 }
 for(let i of internal)if(!used.has(i.id)&&!(i.exclude&&i.note?.trim()&&i.confirmed&&i.documentId))errors.push('Unallocated internal GGR: '+i.provider+' / '+i.category);
 // Independently keyed invoice summary and source GGR total are mandatory.
 try{if(cents(dec(data.invoiceTotal))!==actualTotal)errors.push('Invoice summary total differs from component sum.')}catch{errors.push('Enter the invoice summary total.')}
 try{let s=internal.reduce((a,i)=>add(a,dec(i.ggr)),Z);if(cents(s)!==cents(dec(data.internalTotal)))errors.push('Internal summary GGR differs from internal rows.')}catch{errors.push('Enter the internal summary GGR total.')}
 if(!data.summaryConfirmed)evidenceWarnings.push('Summary totals not manually verified against original documents.');
 if(!invoices.length)errors.push('No invoice components.');
 if(!internal.length&&invoices.some(i=>!results.find(r=>r.id===i.id)?.rule||!['fixed','service'].includes(results.find(r=>r.id===i.id)?.rule?.mode)))errors.push('No internal rows.');
 return {results,errors,evidenceWarnings,summaryChecksPassed:!errors.some(x=>/summary/i.test(x)),actual:fmt(actualTotal),expected:fmt(expectedTotal),difference:fmt(actualTotal-expectedTotal),complete:complete&&!errors.length&&!evidenceWarnings.length,matched:results.filter(x=>['Matched','Auto matched'].includes(x.status)).length,verified:results.filter(x=>x.status==='Matched').length,autoMatched:results.filter(x=>x.status==='Auto matched').length};
}
