const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const json=s=>JSON.parse(new TextDecoder().decode(decode(s)));
let cache;
export async function authenticate(request,env){
 let issuer=String(env.ACCESS_TEAM_DOMAIN||'').replace(/\/$/,'');
 if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)||!env.ACCESS_AUD||!env.ALLOWED_EMAILS)throw Error('Access configuration missing');
 let token=request.headers.get('Cf-Access-Jwt-Assertion');
 if(!token||token.length>12000)throw Error('Missing Access assertion');
 let parts=token.split('.');if(parts.length!==3)throw Error('Invalid token');
 let [h,p,s]=parts,header=json(h),claims=json(p);
 if(header.alg!=='RS256'||typeof header.kid!=='string')throw Error('Invalid algorithm');
 let now=Math.floor(Date.now()/1000);
 if(claims.iss!==issuer||!Array.isArray(claims.aud)||!claims.aud.includes(env.ACCESS_AUD)||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+30||(claims.nbf!=null&&(!Number.isFinite(claims.nbf)||claims.nbf>now+30)))throw Error('Invalid claims');
 let email=String(claims.email||'').toLowerCase();
 if(!email||!String(env.ALLOWED_EMAILS).split(',').map(x=>x.trim().toLowerCase()).includes(email))throw Error('Email not authorized');
 if(!cache||cache.issuer!==issuer||cache.until<now||!cache.keys.some(k=>k.kid===header.kid)){
  let r=await fetch(issuer+'/cdn-cgi/access/certs');if(!r.ok)throw Error('Access keys unavailable');
  let x=await r.json();if(!Array.isArray(x.keys))throw Error('Invalid key set');cache={issuer,keys:x.keys,until:now+300};
 }
 let jwk=cache.keys.find(k=>k.kid===header.kid&&k.kty==='RSA');if(!jwk)throw Error('Unknown signing key');
 let key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(s),new TextEncoder().encode(h+'.'+p)))throw Error('Invalid signature');
 return email;
}
