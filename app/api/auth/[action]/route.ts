import {AuthError} from '../../../../server/email-auth';
import {emailAuth,mutationError,readSessionCookie,sessionCookie} from '../../../../server/auth-runtime';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200,extra:Record<string,string>={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store',...extra}});
export async function POST(request:Request,{params}:{params:Promise<{action:string}>}){
 const blocked=mutationError(request);if(blocked)return blocked;
 const {action}=await params;
 try{
  if(action==='logout'){await emailAuth().logout(readSessionCookie(request.headers.get('cookie')));return json({ok:true},200,{'set-cookie':sessionCookie('',0)});}
  if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'Ожидается JSON.'},415);
  const text=await request.text();if(text.length>2048)return json({error:'Слишком большой запрос.'},413);
  let body;try{body=JSON.parse(text);}catch{return json({error:'Проверьте данные.'},400);}
  if(!body||typeof body!=='object')return json({error:'Проверьте данные.'},400);
  const ip=request.headers.get('x-nf-client-connection-ip')||'unknown';
  if(action==='request')return json(await emailAuth().request(body.email,ip));
  if(action==='verify'){const result=await emailAuth().verify(body.challenge,body.code,ip);return json({member:result.member},200,{'set-cookie':sessionCookie(result.token)});}
  return json({error:'Не найдено.'},404);
 }catch(e){if(e instanceof AuthError)return json({error:e.message},e.status);return json({error:'Не удалось выполнить вход. Попробуйте позже.'},503);}
}
