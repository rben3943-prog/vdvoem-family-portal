import {headers} from 'next/headers';
import {EmailAuth} from './email-auth';
import {database} from './database';
export const authEnv=()=>process.env;
export function emailAuth(){const e=authEnv();return new EmailAuth(database(),{enabled:e.AUTH_EMAIL_ENABLED==='true',pepper:e.AUTH_CODE_SECRET||'',apiKey:e.BREVO_API_KEY||'',sender:e.MAIL_FROM||''});}
export const cookieName=()=>process.env.NODE_ENV==='development'?'vdvoem_session':'__Host-vdvoem_session';
export function readSessionCookie(raw:string|null){const matches=(raw||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookieName()+'='));return matches.length===1?matches[0].slice(cookieName().length+1):null;}
export function sessionCookie(token:string,maxAge=30*86400){return `${cookieName()}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.NODE_ENV==='development'?'':'; Secure'}`;}
export async function currentMember(){
 const h=await headers();const token=readSessionCookie(h.get('cookie'));
 if(token&&authEnv().AUTH_EMAIL_ENABLED==='true'){const member=await emailAuth().session(token);if(member)return member;}
 return null;
}
export function mutationError(request:Request){if(request.headers.get('origin')!==new URL(request.url).origin)return new Response(JSON.stringify({error:'Запрос с другого сайта отклонён.'}),{status:403,headers:{'content-type':'application/json','cache-control':'no-store'}});return null;}
