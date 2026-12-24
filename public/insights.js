// Read-only diagnostics: never change rules, evidence or approval state.
const norm=x=>String(x??'').trim().toUpperCase();
const num=x=>x===null||x===undefined||String(x).trim()===''?null:Number.isFinite(Number(x))?Number(x):null;
export function historicalRows(current,batches){
 const previous=batches.filter(b=>b.id!==current.id&&b.month<current.month&&['company','market','supplier','currency','source_currency'].every(k=>b[k]===current[k])).sort((a,b)=>b.month.localeCompare(a.month));
 const month=previous[0]?.month;if(!month)return {month:null,rows:[]};
 const group=previous.filter(b=>b.month===month);if(group.length!==1)return {month,ambiguous:true,rows:[]};
 const prior=group[0];const rows=(current.data.internal||[]).filter(i=>!i.exclude).map(i=>{const hits=(prior.data.internal||[]).filter(p=>!p.exclude&&norm(p.provider)===norm(i.provider)&&norm(p.category)===norm(i.category));const now=num(i.ggr),before=hits.length===1?num(hits[0].ggr):null;return {provider:i.provider,category:i.category,now,before,change:now===null||before===null?null:now-before,verified:!!i.confirmed&&hits.length===1&&!!hits[0].confirmed}});return {month,rows};
}
export function lineInsights(r,inv){
 const issues=r.issues||[], warnings=r.evidenceWarnings||[];const diff=num(r.diff),ggr=num(r.ggrDiff);const rate=num(inv?.rate),billed=num(inv?.ggr),actual=num(inv?.actual),fee=num(inv?.fee);const out=[];
 if(ggr!==null)out.push(ggr===0?'GGR agrees with configured conversion':'GGR differs from configured conversion');
 if(diff!==null)out.push(diff===0?'Configured payable agrees':Math.abs(diff)<=0.01000001?'One-cent variance: rounding candidate, not waived':'Configured payable differs');
 if(rate!==null&&rate>0&&billed!==null&&billed>0&&actual!==null&&fee!==null&&actual>=fee)out.push('Implied invoice royalty-to-payable FX: '+((actual-fee)/(billed*rate/100)).toFixed(6)+' (diagnostic only; not an approved rate)');
 if(warnings.some(x=>/not independently validated/i.test(x)))out.push('Independent fee/service evidence missing');
 if(issues.some(x=>/Missing approved FX/.test(x)))out.push('Configure independently approved FX; do not derive it from the payable');
 return out;
}
