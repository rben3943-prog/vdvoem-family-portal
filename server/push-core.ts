import type {Database} from './database-core';
import type {Household,Collection} from '../app/model';
export type Subscription={endpoint:string;keys:{p256dh:string;auth:string}};
export type PushMessage={title:string;body:string;url:string;tag:string;ttl?:number};
export type Delivery=(subscription:Subscription,message:PushMessage)=>Promise<unknown>;
type PushRow={id:string;endpoint:string;p256dh:string;auth:string};
export function validSubscription(value:unknown):value is Subscription {
 if(!value||typeof value!=='object')return false;
 const s=value as Subscription;
 if(typeof s.endpoint!=='string'||s.endpoint.length>2048)return false;
 try{const u=new URL(s.endpoint);const host=u.hostname;
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return false;
  if(!(host==='fcm.googleapis.com'||host==='updates.push.services.mozilla.com'||host.endsWith('.push.apple.com')||host.endsWith('.notify.windows.com')))return false;
 }catch{return false;}
 return !!s.keys&&typeof s.keys.p256dh==='string'&&/^B[A-Za-z0-9_-]{86}$/.test(s.keys.p256dh)&&typeof s.keys.auth==='string'&&/^[A-Za-z0-9_-]{22}$/.test(s.keys.auth);
}
const labels:Record<Collection,string>={shopping:'Покупки',tasks:'Задачи',plans:'Планы',wishes:'Вишлист',expenses:'Бюджет',goals:'Копилки'};
export function additions(before:Household,next:Household,actor:{id:string;name:string}) {
 return (Object.keys(labels) as Collection[]).flatMap(collection=>{
  const old=new Set(before[collection].map(x=>x.id));
  const items=next[collection].filter(x=>!old.has(x.id));
  if(!items.length)return [];
  const page=collection==='expenses'||collection==='goals'?'budget':collection;
  return [{ids:items.map(x=>`${collection}:${x.id}`),message:{title:`${labels[collection]} · ${actor.name}`,body:collection==='expenses'||collection==='goals'?`Новых записей: ${items.length}. Откройте раздел, чтобы посмотреть.`:items.slice(0,2).map(x=>x.title).join(' · ')+(items.length>2?` · ещё ${items.length-2}`:''),url:`/#${page}`,tag:`vdvoem-${page}`} satisfies PushMessage}];
 });
}
export async function pruneSubscriptions(db:Database,now=Math.floor(Date.now()/1000)){
 await db.prepare('DELETE FROM push_subscriptions WHERE NOT EXISTS (SELECT 1 FROM email_sessions s WHERE s.token_hash=push_subscriptions.session_hash AND s.member_id=push_subscriptions.member_id AND s.expires_at>?)').bind(now).run();
}
export async function registerSubscription(db:Database,id:string,memberId:string,session:string,subscription:Subscription,now=Math.floor(Date.now()/1000)){
 await pruneSubscriptions(db,now);
 // Existing endpoints can renew even when this member reached the device limit.
 return db.prepare('INSERT INTO push_subscriptions (id,member_id,session_hash,endpoint,p256dh,auth,created_at) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM push_subscriptions WHERE member_id=?)<10 OR EXISTS (SELECT 1 FROM push_subscriptions WHERE id=? AND member_id=?) ON CONFLICT(id) DO UPDATE SET member_id=EXCLUDED.member_id,session_hash=EXCLUDED.session_hash,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth RETURNING id').bind(id,memberId,session,subscription.endpoint,subscription.keys.p256dh,subscription.keys.auth,now,memberId,id,memberId).first();
}
export async function dispatchChanges(db:Database,before:Household,next:Household,actor:{id:string;name:string},deliver:Delivery){
 const changes=additions(before,next,actor);if(!changes.length)return;
 await pruneSubscriptions(db);
 // Keep one row per endpoint and tie it to a live login. Never notify the author.
 const rows=await db.prepare('SELECT COALESCE(json_agg(p),\'[]\'::json) AS subscriptions FROM (SELECT id,endpoint,p256dh,auth FROM push_subscriptions WHERE member_id<>? LIMIT 10) p').bind(actor.id).first<{subscriptions:PushRow[]}>();
 const subscriptions=rows?.subscriptions||[];
 for(const change of changes){
  // A restored item (Undo) must not notify the partner a second time.
  const fresh=await db.prepare('INSERT INTO push_events (id,created_at) SELECT value,? FROM jsonb_array_elements_text(?::jsonb) ON CONFLICT(id) DO NOTHING RETURNING id').bind(Math.floor(Date.now()/1000),JSON.stringify(change.ids)).first();
  if(!fresh)continue;
  await Promise.all(subscriptions.map(async s=>{try{await deliver({endpoint:s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth}},change.message);}catch(e){const code=(e as {statusCode?:number}).statusCode;if(code===404||code===410)await db.prepare('DELETE FROM push_subscriptions WHERE id=? AND endpoint=?').bind(s.id,s.endpoint).run();else console.warn('Push delivery unavailable',code||'network');}}));
 }
}
