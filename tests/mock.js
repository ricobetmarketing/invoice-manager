// Test-only adapters. Never deployed: Cloudflare serves public/ and functions/.
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
export function mockEnv(){
 const sql=new DatabaseSync(':memory:');sql.exec(fs.readFileSync(new URL('../schema.sql',import.meta.url),'utf8'));
 function statement(q,args=[]){return {bind:(...values)=>statement(q,values),all:async()=>({results:sql.prepare(q).all(...args)}),first:async()=>sql.prepare(q).get(...args)||null,run:async()=>({meta:{changes:Number(sql.prepare(q).run(...args).changes)}})}}
 const DB={prepare:statement,batch:async stmts=>{sql.exec('BEGIN');try{let r=[];for(let s of stmts)r.push(await s.run());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
 let files=new Map();const STORAGE={put:async(k,b)=>files.set(k,b),delete:async k=>files.delete(k),get:async k=>files.has(k)?{body:new Uint8Array(files.get(k)),arrayBuffer:async()=>files.get(k)}:null};
 return {DB,STORAGE,sql,files};
}
