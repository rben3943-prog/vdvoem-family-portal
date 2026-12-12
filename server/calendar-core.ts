import type {Database} from './database-core';
import type {Household,Item} from '../app/model';
import type {Delivery,PushMessage} from './push-core';
const dayMs=86400000;
export function moscowClock(now:Date){const iso=new Date(now.getTime()+3*3600000).toISOString();return {date:iso.slice(0,10),minutes:Number(iso.slice(11,13))*60+Number(iso.slice(14,16))};}
export function calendarPlans(plans:Item[],now:Date){
 return plans.flatMap(plan=>{
  const deadline=plan.date?Date.parse(plan.date+'T23:59:00+03:00'):NaN;
  if(!plan.done&&!(Number.isFinite(deadline)&&deadline<=now.getTime())){const clean={...plan};delete clean.completedAt;return [clean];}
  const completed=plan.completedAt?Date.parse(plan.completedAt):Math.min(Number.isFinite(deadline)?deadline:now.getTime(),now.getTime());
  const closed=Number.isFinite(completed)?completed:now.getTime();
  if(now.getTime()-closed>=dayMs)return [];
  return [{...plan,done:true,completedAt:new Date(closed).toISOString()}];
 });
}
export function normalizePlanCompletion(before:Item[],next:Item[],now:Date){
 const previous=new Map(before.map(p=>[p.id,p]));
 return next.map(p=>{const clean={...p};const old=previous.get(p.id);if(old?.done&&old.date!==p.date&&p.date&&Date.parse(p.date+'T23:59:00+03:00')>now.getTime())clean.done=false;if(clean.done)clean.completedAt=previous.get(p.id)?.done&&previous.get(p.id)?.completedAt?previous.get(p.id)!.completedAt:now.toISOString();else delete clean.completedAt;return clean;});
}
type HomeRow={payload:string;version:number;updated_at:string};
export async function maintainCalendar(db:Database,now:Date){
 for(let retry=0;retry<5;retry++){
  const row=await db.prepare('SELECT payload,version,updated_at FROM households WHERE id=?').bind('home').first<HomeRow>();if(!row)return null;
  const data=JSON.parse(row.payload) as Household;const plans=calendarPlans(data.plans,now);
  if(JSON.stringify(plans)===JSON.stringify(data.plans))return {data,version:row.version,updatedAt:row.updated_at};
  const next={...data,plans},stamp=now.toISOString();const result=await db.prepare('UPDATE households SET payload=?,version=version+1,updated_at=? WHERE id=? AND version=?').bind(JSON.stringify(next),stamp,'home',row.version).run();
  if(result.meta.changes===1)return {data:next,version:row.version+1,updatedAt:stamp};
 }
 throw new Error('Calendar changed concurrently; retry maintenance');
}
export function todayMessage(plans:Item[],now:Date):PushMessage|null{
 const clock=moscowClock(now);const today=plans.filter(p=>!p.done&&p.date===clock.date).sort((a,b)=>(a.time||'99:99').localeCompare(b.time||'99:99'));
 if(!today.length)return null;
 const body=today.slice(0,5).map(p=>(p.time?p.time+' — ':'')+p.title).join(' · ')+(today.length>5?` · ещё ${today.length-5}`:'');
 return {title:'Сегодня запланировано',body,url:'/#plans',tag:'vdvoem-calendar-today',ttl:Math.max(60,Math.floor((Date.parse(clock.date+'T23:59:00+03:00')-now.getTime())/1000))};
}
type Target={id:string;endpoint:string;p256dh:string;auth:string};
export async function runCalendar(db:Database,mode:'morning'|'close',now:Date,deliver:Delivery){
 const home=await maintainCalendar(db,now);if(!home||mode==='close')return {sent:0,failed:0};
 const clock=moscowClock(now);if(clock.minutes<540||clock.minutes>555)return {sent:0,failed:0};
 const message=todayMessage(home.data.plans,now);if(!message)return {sent:0,failed:0};
 const seconds=Math.floor(now.getTime()/1000);
 const row=await db.prepare('SELECT COALESCE(json_agg(p),\'[]\'::json) AS targets FROM (SELECT p.id,p.endpoint,p.p256dh,p.auth FROM push_subscriptions p JOIN email_sessions s ON s.token_hash=p.session_hash AND s.member_id=p.member_id WHERE s.expires_at>? LIMIT 20) p').bind(seconds).first<{targets:Target[]}>();
 let sent=0,failed=0;
 await Promise.all((row?.targets||[]).map(async target=>{
  const id=`${clock.date}:${target.id}`;
  const claim=await db.prepare('INSERT INTO calendar_reminders (id,state,lease_until,attempts,created_at) VALUES (?,\'sending\',?,1,?) ON CONFLICT(id) DO UPDATE SET state=\'sending\',lease_until=EXCLUDED.lease_until,attempts=calendar_reminders.attempts+1 WHERE calendar_reminders.state<>\'sent\' AND calendar_reminders.lease_until<=? AND calendar_reminders.attempts<3 RETURNING id').bind(id,seconds+300,seconds,seconds).first();
  if(!claim)return;
  try{await deliver({endpoint:target.endpoint,keys:{p256dh:target.p256dh,auth:target.auth}},message);await db.prepare('UPDATE calendar_reminders SET state=\'sent\' WHERE id=?').bind(id).run();sent++;}
  catch(e){const status=(e as {statusCode?:number}).statusCode;if(status===404||status===410){await db.prepare('DELETE FROM push_subscriptions WHERE id=? AND endpoint=?').bind(target.id,target.endpoint).run();await db.prepare('UPDATE calendar_reminders SET state=\'sent\' WHERE id=?').bind(id).run();}else{await db.prepare('UPDATE calendar_reminders SET state=\'pending\',lease_until=? WHERE id=?').bind(seconds+60,id).run();failed++;}}
 }));
 await db.prepare('DELETE FROM calendar_reminders WHERE created_at<?').bind(seconds-7*86400).run();
 return {sent,failed};
}
