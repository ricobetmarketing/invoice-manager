// Optional test using your private PDF; NEVER commit that PDF to GitHub.
import fs from 'node:fs';import assert from 'node:assert/strict';import {parseInvoice} from '../lib/extract.js';
const path=process.env.PRIVATE_PDF_PATH;if(!path)throw Error('Set PRIVATE_PDF_PATH to local PDF');
const pdf=await import(process.env.PDFJS_PATH||'pdfjs-dist/legacy/build/pdf.mjs');
let doc=await pdf.getDocument({data:new Uint8Array(fs.readFileSync(path)),isEvalSupported:false,useSystemFonts:true,disableFontFace:true}).promise,pages=[];
try{for(let i=1;i<=doc.numPages;i++){let p=await doc.getPage(i),c=await p.getTextContent(),lines=new Map();for(let item of c.items){if(!item.str)continue;let y=Math.round(item.transform[5]/2)*2;let row=lines.get(y)||[];row.push(item);lines.set(y,row)}pages.push([...lines.entries()].sort((a,b)=>b[0]-a[0]).map(([,items])=>items.sort((a,b)=>a.transform[4]-b.transform[4]).map(t=>t.str).join(' ')).join('\n'))}}finally{await doc.destroy()}
let parsed=parseInvoice(pages);assert.equal(pages.length,25);assert.equal(parsed.rows.length,24);assert.ok(parsed.total);console.log('Private regression: 25 pages, 24 summary rows, subtotal recognized. No invoice figures written.');
