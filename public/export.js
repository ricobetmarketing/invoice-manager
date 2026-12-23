const text=new TextEncoder();
const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const safe=s=>{s=String(s??'');return /^[\s]*[=+@\-]/.test(s)&&!/^[-+]?\d+(\.\d+)?$/.test(s)? "'"+s:s};
export const csv=rows=>'\uFEFF'+rows.map(r=>r.map(v=>'"'+safe(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
export function download(name,content,type){let a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
const crc=buf=>{let c=-1;for(let v of buf){c^=v;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^-1)>>>0};
const head=n=>new Uint8Array(n);
const u16=(a,o,v)=>new DataView(a.buffer).setUint16(o,v,true);
const u32=(a,o,v)=>new DataView(a.buffer).setUint32(o,v,true);
function zip(files){
 let parts=[],dirs=[],offset=0,dirSize=0;
 for(let [name,value] of Object.entries(files)){
  let n=text.encode(name),b=text.encode(value),c=crc(b),h=head(30),d=head(46);
  u32(h,0,0x04034b50);u16(h,4,20);u32(h,14,c);u32(h,18,b.length);u32(h,22,b.length);u16(h,26,n.length);
  u32(d,0,0x02014b50);u16(d,4,20);u16(d,6,20);u32(d,16,c);u32(d,20,b.length);u32(d,24,b.length);u16(d,28,n.length);u32(d,42,offset);
  parts.push(h,n,b);dirs.push(d,n);offset+=h.length+n.length+b.length;dirSize+=d.length+n.length;
 }
 let end=head(22);u32(end,0,0x06054b50);u16(end,8,dirs.length/2);u16(end,10,dirs.length/2);u32(end,12,dirSize);u32(end,16,offset);
 return new Blob([...parts,...dirs,end]);
}
const col=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
export function xlsx(rows){
 let sheet=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>{let a=col(j)+(i+1),s=String(v??'');return typeof v==='number'&&Number.isFinite(v)?'<c r="'+a+'"><v>'+v+'</v></c>':'<c r="'+a+'" t="inlineStr"><is><t xml:space="preserve">'+xml(s)+'</t></is></c>'}).join('')+'</row>').join('');
 const H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 return zip({
 '[Content_Types].xml':H+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 '_rels/.rels':H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':H+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Reconciliation" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':H+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 'xl/worksheets/sheet1.xml':H+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+sheet+'</sheetData></worksheet>'
 });
}
