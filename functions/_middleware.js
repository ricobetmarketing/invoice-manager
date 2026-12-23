import {authenticate} from '../lib/auth.js';
export async function onRequest(ctx){
 let r=ctx.request, actor;
 try{actor=await authenticate(r,ctx.env)}catch(e){return new Response('Access denied. Sign in through Cloudflare Access and verify LEDGER configuration.',{status:401,headers:{'Cache-Control':'no-store','Content-Type':'text/plain'}})}
 if(!['GET','HEAD','OPTIONS'].includes(r.method)&&r.headers.get('Origin')!==new URL(r.url).origin)return new Response('Invalid origin',{status:403});
 ctx.data.actor=actor;
 let out=await ctx.next(),h=new Headers(out.headers);h.set('Cache-Control','private, no-store');h.set('X-Content-Type-Options','nosniff');h.set('Referrer-Policy','no-referrer');let original=/^\/api\/batches\/[^/]+\/documents\/[^/]+$/.test(new URL(r.url).pathname);h.set('X-Frame-Options',original?'SAMEORIGIN':'DENY');h.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-src 'self' blob:; frame-ancestors " + (original?"'self'":"'none'") + "; base-uri 'none'; form-action 'self'");
 return new Response(out.body,{status:out.status,headers:h});
}
