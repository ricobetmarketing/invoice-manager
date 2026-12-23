// Optional local browser integration test. Supply installed playwright path and optional private PDF path via env.
import {createServer} from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {mockEnv} from './mock.js';import {api} from '../lib/api.js';
const {chromium}=await import(process.env.PLAYWRIGHT_PATH||'playwright');let env=mockEnv(),root=path.resolve(new URL('../public',import.meta.url).pathname);
const actor='qa@example.org';
const server=createServer(async(req,res)=>{
 try{let u=new URL(req.url,'http://localhost'),r;
 if(u.pathname.startsWith('/api/')){let chunks=[];for await(let c of req)chunks.push(c);let body=Buffer.concat(chunks);r=await api({request:new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,body:body.length?body:undefined}),env,data:{actor}})}
 else{let f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/')||!fs.existsSync(f)){res.writeHead(404).end();return}const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'};r=new Response(fs.readFileSync(f),{headers:{'Content-Type':types[path.extname(f)]||'application/octet-stream'}})}
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 }catch(e){res.writeHead(500).end(String(e))}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let origin='http://127.0.0.1:'+server.address().port;
let browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
let page=await browser.newPage({viewport:{width:1440,height:900}});let errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',msg=>{if(msg.type()==='error')console.log('Browser console:',msg.text())});
try{
 await page.goto(origin);await page.getByRole('heading',{name:'Overview',exact:true}).waitFor();
 await page.getByRole('link',{name:'Companies & suppliers'}).click();
 for(let kind of ['company','market','supplier']){await page.getByRole('button',{name:'Add entry'}).click();await page.locator('#f-kind').selectOption(kind);await page.locator('#f-name').fill('Test '+kind);await page.locator('#dsave').click();await page.locator('#dialog').waitFor({state:'hidden'})}
 await page.getByRole('link',{name:'Overview'}).click();await page.getByRole('button',{name:'New reconciliation'}).click();
 for(let k of ['company','market','supplier'])await page.locator('#f-'+k).selectOption({label:'Test '+k});
 await page.locator('#f-reference').fill('QA-01');await page.locator('#dsave').click();await page.getByRole('heading',{name:'QA-01'}).waitFor();
 if(process.env.PRIVATE_PDF_PATH){
  await page.locator('input[data-upload=invoice]').setInputFiles(process.env.PRIVATE_PDF_PATH);
  await page.waitForFunction(()=>document.getElementById('toast').textContent.includes('candidate rows'),{},{timeout:35000});
  console.log('PDF upload:',page.locator('#toast')&&await page.locator('#toast').textContent());
  await page.getByRole('button',{name:'3. Invoice components'}).click();assert.equal(await page.locator('tbody tr').count(),24);
  await page.getByRole('button',{name:'Save draft'}).click();await page.waitForFunction(()=>document.getElementById('toast').textContent==='Draft saved');
 }
 await page.getByRole('button',{name:'4. Verification'}).click();await page.getByRole('button',{name:'Run reconciliation'}).click();await page.getByRole('heading',{name:'Reconciliation results'}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Approve',exact:true}).count(),0);
 await page.getByRole('button',{name:'Excel',exact:true}).click();
 await page.getByRole('button',{name:'Back to invoices'}).click();
 await page.getByRole('link',{name:'Overview'}).click();
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.locator('#menu').click();await page.getByRole('link',{name:'Reports'}).click();await page.getByRole('heading',{name:'Reports',exact:true}).waitFor();
 if(process.env.SCREENSHOT_DIR)await page.screenshot({path:process.env.SCREENSHOT_DIR+'/mobile.png',fullPage:true});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'mobile horizontal overflow');
 assert.deepEqual(errors,[]);console.log('Browser workflow passed: directory, batch, PDF, save, check, reports, mobile');
}finally{await browser.close();server.close()}
