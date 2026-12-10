import {currentMember,mutationError,readSessionCookie} from '../../../server/auth-runtime';
import {database} from '../../../server/database';
import {digest} from '../../../server/email-auth';
import {validSubscription,registerSubscription} from '../../../server/push-core';
import {pushConfigured,deliverPush} from '../../../server/push-runtime';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
export async function GET(request:Request){
 const member=await currentMember();if(!member)return json({error:'Войдите снова.'},401);
 try{const db=database();const session=await digest(readSessionCookie(request.headers.get('cookie'))!);const row=await db.prepare('SELECT COALESCE(json_agg(id),\'[]\'::json) AS ids FROM push_subscriptions WHERE member_id=? AND session_hash=?').bind(member.id,session).first<{ids:string[]}>();return json({configured:pushConfigured(),publicKey:process.env.WEB_PUSH_PUBLIC_KEY||'',subscriptions:row?.ids||[]});}catch{return json({error:'Не удалось загрузить настройки уведомлений.'},503);}
}
export async function POST(request:Request){
 const blocked=mutationError(request);if(blocked)return blocked;
 const member=await currentMember();if(!member)return json({error:'Войдите снова.'},401);
 if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'Ожидается JSON.'},415);
 const text=await request.text();if(text.length>8192)return json({error:'Слишком большой запрос.'},413);
 let body;try{body=JSON.parse(text);}catch{return json({error:'Некорректный запрос.'},400);}
 if(!body||!['subscribe','unsubscribe','test'].includes(body.action)||!validSubscription(body.subscription))return json({error:'Проверьте настройки уведомлений.'},400);
 try{
  const db=database(),now=Math.floor(Date.now()/1000),id=await digest(body.subscription.endpoint),session=await digest(readSessionCookie(request.headers.get('cookie'))!);
  if(body.action==='unsubscribe'){await db.prepare('DELETE FROM push_subscriptions WHERE id=? AND member_id=?').bind(id,member.id).run();return json({ok:true});}
  if(!pushConfigured())return json({error:'Уведомления ещё подключаются. Попробуйте позже.'},503);
  if(body.action==='subscribe'){
   const result=await registerSubscription(db,id,member.id,session,body.subscription,now);
   if(!result)return json({error:'Подключено слишком много устройств. Отключите уведомления на одном из них.'},429);
   return json({ok:true});
  }
  const own=await db.prepare('SELECT id FROM push_subscriptions WHERE id=? AND member_id=? AND session_hash=?').bind(id,member.id,session).first();if(!own)return json({error:'Сначала включите уведомления на этом устройстве.'},403);
  const key=await digest(`push-test:${member.id}:${Math.floor(now/60)}`);const allowed=await db.prepare('INSERT INTO auth_limits (key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=auth_limits.count+1 WHERE auth_limits.count<3 RETURNING count').bind(key,now+120).first();if(!allowed)return json({error:'Подождите минуту перед следующей проверкой.'},429);
  await deliverPush(body.subscription,{title:'Вдвоём · всё подключено',body:'Здесь появятся новые записи вашей второй половинки.',url:'/#home',tag:'vdvoem-test'});return json({ok:true});
 }catch{return json({error:'Не удалось подключить уведомления. Проверьте соединение и повторите.'},503);}
}
