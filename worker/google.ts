// Google OIDC ID-token verification. Only invoked after server-side code exchange.
const bytes=(value:string)=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'=')),c=>c.charCodeAt(0))
const parsed=(value:string)=>JSON.parse(new TextDecoder().decode(bytes(value)))
export type GoogleIdentity={sub:string;email:string;email_verified:boolean;hd?:string}
export async function verifyGoogleToken(token:string,clientId:string,nonce:string,keys:JsonWebKey[],now=Date.now()/1000):Promise<GoogleIdentity>{
 const parts=token.split('.');if(parts.length!==3)throw Error('Invalid token')
 const header=parsed(parts[0]),claims=parsed(parts[1])
 if(header.alg!=='RS256'||typeof header.kid!=='string')throw Error('Invalid algorithm')
 const jwk=keys.find(k=>(k as JsonWebKey&{kid?:string}).kid===header.kid&&k.kty==='RSA')
 if(!jwk)throw Error('Key not found')
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1])))throw Error('Invalid signature')
 if(!['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||claims.aud!==clientId||(claims.azp&&claims.azp!==clientId)||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||claims.nonce!==nonce||typeof claims.sub!=='string'||!claims.sub||typeof claims.email!=='string'||claims.email_verified!==true)throw Error('Invalid identity claims')
 return {sub:claims.sub,email:claims.email,email_verified:true,hd:typeof claims.hd==='string'?claims.hd:undefined}
}
