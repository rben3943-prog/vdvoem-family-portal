import {currentMember,mutationError} from '../../../server/auth-runtime';
import {database} from '../../../server/database';
import {preparePhoto} from '../../../server/photo-image';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
export async function GET(request:Request){
 if(!await currentMember())return json({error:'Войдите снова.'},401);
 try{const db=database(),url=new URL(request.url),image=url.searchParams.get('image');
 if(image){if(!validId(image))return json({error:'Не найдено.'},404);const row=await db.prepare('SELECT image_base64 FROM feed_posts WHERE id=? AND deleted_at IS NULL').bind(image).first<{image_base64:string}>();if(!row?.image_base64)return json({error:'Не найдено.'},404);return new Response(Buffer.from(row.image_base64,'base64'),{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});}
 const before=url.searchParams.get('before');if(before&&!/^\d{1,18}$/.test(before))return json({error:'Неверная страница.'},400);
 // The database wrapper exposes single rows; aggregate the bounded page in SQL.
 const page=await db.prepare("SELECT COALESCE(json_agg(p), '[]'::json) AS posts FROM (SELECT seq::text,id,author_id,body,credit,kind,created_at,(image_base64 IS NOT NULL) AS has_image FROM feed_posts WHERE deleted_at IS NULL AND seq < ? ORDER BY seq DESC LIMIT 21) p").bind(before||'9223372036854775807').first<{posts:any[]}>();
 const rows=page?.posts||[];return json({posts:rows.slice(0,20),next:rows.length>20?rows[19].seq:null});
 }catch{return json({error:'Не удалось загрузить ленту.'},503);}
}
export async function POST(request:Request){
 const blocked=mutationError(request);if(blocked)return blocked;const member=await currentMember();if(!member)return json({error:'Войдите снова.'},401);
 try{if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'Ожидается запись.'},415);
 const reader=request.body?.getReader();let size=0;const parts:Uint8Array[]=[];if(reader)for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>1120000){await reader.cancel();return json({error:'Картинка слишком большая.'},413);}parts.push(r.value);}
 let b;try{b=JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{return json({error:'Не удалось прочитать запись.'},400);}
 if(!validId(b?.id)||typeof b.body!=='string'||b.body.length>3000||typeof b.credit!=='string'||b.credit.length>120||!['note','quote'].includes(b.kind)||(!b.body.trim()&&!b.image))return json({error:'Добавьте текст или картинку. Текст — до 3000 символов.'},400);
 let image=null;if(b.image){try{image=(await preparePhoto(b.image)).image.toString('base64');}catch{return json({error:'Не удалось прочитать картинку. Выберите другой JPEG, PNG или WebP.'},400);}}
 const db=database();const limit=await db.prepare('INSERT INTO auth_limits (key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=auth_limits.count+1 WHERE auth_limits.count<20 RETURNING count').bind(`feed:${member.id}:${Math.floor(Date.now()/600000)}`,Math.floor(Date.now()/1000)+600).first();if(!limit)return json({error:'Слишком много публикаций. Попробуйте через несколько минут.'},429);
 await db.prepare('INSERT INTO feed_posts (id,author_id,body,credit,kind,image_base64,created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING').bind(b.id,member.id,b.body.trim(),b.credit.trim(),b.kind,image,new Date().toISOString()).run();return json({ok:true});
 }catch{return json({error:'Не удалось сохранить запись. Попробуйте снова.'},503);}
}
export async function PATCH(request:Request){
 const blocked=mutationError(request);if(blocked)return blocked;const member=await currentMember();if(!member)return json({error:'Войдите снова.'},401);
 try{const text=await request.text();if(text.length>300)return json({error:'Неверный запрос.'},400);const b=JSON.parse(text);if(!validId(b.id)||typeof b.restore!=='boolean')return json({error:'Неверная запись.'},400);
 const r=await database().prepare('UPDATE feed_posts SET deleted_at=? WHERE id=? AND author_id=?').bind(b.restore?null:new Date().toISOString(),b.id,member.id).run();return r.meta.changes?json({ok:true}):json({error:'Можно убирать только свои записи.'},403);
 }catch{return json({error:'Не удалось изменить запись.'},503);}
}
