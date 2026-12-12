import {database} from '../../../server/database';
import {currentMember} from '../../../server/auth-runtime';
import {publicMember} from '../../../server/email-auth';
import {familyMembers} from '../../../server/family-members';
import { validatePayload,collections,type Household } from '../../model';
import initial from '../../../server/migration.json';
import {dispatchChanges} from '../../../server/push-core';
import {deliverPush,pushConfigured} from '../../../server/push-runtime';
import {maintainCalendar,calendarPlans,normalizePlanCompletion} from '../../../server/calendar-core';
export const dynamic='force-dynamic';
type Row={owner_id:string;payload:string;version:number;updated_at:string};
const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
async function home(userId:string){
 const db=database();
 await db.prepare('INSERT INTO households (id,owner_id,payload,version,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind('home',userId,JSON.stringify(initial),1,new Date().toISOString()).run();
 const row=await db.prepare('SELECT owner_id,payload,version,updated_at FROM households WHERE id=?').bind('home').first<Row>();
 return {db,row};
}
export async function GET(){
 const member=await currentMember();if(!member)return json({error:'Войдите, чтобы открыть пространство.'},401);
 try{const {db}=await home(familyMembers[0].id);const state=await maintainCalendar(db,new Date());if(!state)return json({error:'Не удалось найти пространство.'},503);state.data.members=familyMembers.map(publicMember);return json({...state,member:publicMember(member)});}
 catch{ return json({error:'Не удалось загрузить пространство. Повторите попытку.'},503); }
}
export async function PUT(request:Request){
 const member=await currentMember();if(!member)return json({error:'Сессия закончилась. Войдите снова.'},401);
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Запрос с другого сайта отклонён.'},403);
 if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'Ожидается JSON.'},415);
 const text=await request.text();if(text.length>1000000)return json({error:'Слишком большой объём данных.'},413);
 let body;try{body=JSON.parse(text);}catch{return json({error:'Некорректные данные.'},400);}
 if(!body||typeof body!=='object'||!Number.isSafeInteger(body.version)||!validatePayload(body.data))return json({error:'Проверьте названия, даты и суммы.'},400);
 try{
  const {row,db}=await home(familyMembers[0].id);if(!row)return json({error:'Пространство не найдено.'},503);
  const current=JSON.parse(row.payload) as Household;
  // Assign ownership server-side. A partner can see personal wishes, but cannot alter them.
  const wishes=body.data.wishes as Household['wishes'];
  for(const wish of wishes){const previous=current.wishes.find(w=>w.id===wish.id);if(previous&&previous.scope!=='shared'&&previous.ownerId!==member.id&&JSON.stringify(previous)!==JSON.stringify(wish))return json({error:'Личное желание может менять только его автор.'},403);if(!previous){wish.ownerId=member.id;}else if(wish.ownerId!==previous.ownerId)return json({error:'Нельзя менять автора желания.'},403);}
  if(current.wishes.some(w=>w.scope!=='shared'&&w.ownerId!==member.id&&!wishes.some(n=>n.id===w.id)))return json({error:'Нельзя удалять личные желания партнёра.'},403);
  const next={...current,...Object.fromEntries(collections.map(k=>[k,body.data[k]])),members:familyMembers.map(publicMember)};
  const instant=new Date();next.plans=calendarPlans(normalizePlanCompletion(current.plans,next.plans,instant),instant);
  const now=instant.toISOString();
  const result=await db.prepare('UPDATE households SET payload=?,version=version+1,updated_at=? WHERE id=? AND version=?').bind(JSON.stringify(next),now,'home',body.version).run();
  if(result.meta.changes!==1)return json({error:'Данные изменились на другом устройстве. Обновите страницу и повторите.'},409);
  // A push outage must never turn a successfully saved edit into a failed save.
  if(pushConfigured())try{await dispatchChanges(db,current,next,member,deliverPush);}catch{console.warn('Push dispatch unavailable');}
  return json({data:next,version:body.version+1,updatedAt:now});
 }catch{return json({error:'Не удалось сохранить изменения. Повторите попытку.'},503);}
}
