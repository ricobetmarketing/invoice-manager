// Summary table parser for the supplied invoice layout; unknown formats produce no rows.
// All values are candidates and must be reviewed against the original.
const number='[+-]?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?';
const row=new RegExp('\\b(INV-[A-Z0-9-]+)\\s+([A-Za-z0-9_()\\/-]+)\\s+(?:([A-Z]{3,4})\\s+)?('+number+'%?(?:-'+number+')?)%\\s+('+number+')\\b','gi');
const clean=x=>String(x??'').replaceAll(',','');
export function parseInvoice(pages){
 const p=pages[0]||'', output=[];
 for(const m of p.matchAll(row)){
  let detail=pages.slice(1).find(t=>t.includes(m[1]))||'';
  let raw='',quoted='',fee='',rate=m[4].includes('-')?'':clean(m[4]);
  // For simple one-rate detail only, capture @ Total W/L row. FX meaning still needs confirmation.
  let candidates=[...detail.matchAll(new RegExp('('+number+')\\s+('+number+')\\s+('+number+')\\s+('+number+')','g'))];
  let marker=detail.indexOf('@ Total W/L');
  if(marker>=0&&rate&&candidates.length&&(detail.match(/@ Total W\/L/g)||[]).length===1){
   let hit=candidates.find(x=>x.index>marker&&clean(x[3])*1===Number(rate));
   if(hit&&Number(clean(hit[4]))===0){quoted=clean(hit[1]);raw=clean(hit[2]);fee='0';}
  }
  output.push({reference:m[1],alias:m[2],category:'',ggr:raw,rate,fx:quoted,fee:fee==='0.00'?'0': '',actual:clean(m[5]),quantity:'',quantityEvidence:'',note:'Summary row; check detailed page, currency and split charges.'});
 }
 let total=p.match(new RegExp('Subtotal Payable\\s*\\(RM\\)\\s*('+number+')','i'));
 return {rows:output,total:total?clean(total[1]):'',reference:p.match(/Invoice No\s*#\s*([A-Z0-9-]+)/i)?.[1]||''};
}
