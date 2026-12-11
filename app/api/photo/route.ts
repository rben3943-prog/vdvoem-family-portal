import {currentMember,mutationError} from '../../../server/auth-runtime';
import {database} from '../../../server/database';
import {digest} from '../../../server/email-auth';
import {photoInfo,savePhoto} from '../../../server/photo-core';
import {preparePhoto} from '../../../server/photo-image';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','Content-Type':'application/json'};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
export async function GET(request:Request){
 if(!await currentMember())return json({error:'Войдите, чтобы увидеть фото.'},401);
 try{const db=database();if(new URL(request.url).searchParams.get('image')==='1'){const row=await db.prepare('SELECT image_base64 FROM home_photo WHERE id=?').bind('home').first<{image_base64:string}>();if(!row)return json({error:'Фото пока нет.'},404);return new Response(new Uint8Array(Buffer.from(row.image_base64,'base64')),{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});}return json({photo:await photoInfo(db)});}catch{return json({error:'Не удалось загрузить фото. Попробуйте позже.'},503);}
}
async function limitedText(request:Request){const reader=request.body?.getReader();if(!reader)return '';let length=0;const parts:Uint8Array[]=[];for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>1100200){await reader.cancel();throw new Error('Файл слишком большой.');}parts.push(value);}return Buffer.concat(parts).toString('utf8');}
export async function PUT(request:Request){
 const blocked=mutationError(request);if(blocked)return blocked;
 const member=await currentMember();if(!member)return json({error:'Войдите снова, чтобы заменить фото.'},401);
 if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'Ожидается фотография.'},415);
 let body;try{body=JSON.parse(await limitedText(request));}catch{return json({error:'Не удалось прочитать файл. Попробуйте фото поменьше.'},400);}
 if(!body||!Number.isSafeInteger(body.version)||body.version<0)return json({error:'Обновите страницу и повторите.'},400);
 try{const db=database(),now=Math.floor(Date.now()/1000),key=await digest(`photo:${member.id}:${Math.floor(now/600)}`);const allowed=await db.prepare('INSERT INTO auth_limits (key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=auth_limits.count+1 WHERE auth_limits.count<10 RETURNING count').bind(key,now+600).first();if(!allowed)return json({error:'Слишком много замен подряд. Попробуйте через несколько минут.'},429);
  let prepared;try{prepared=await preparePhoto(body.image);}catch{return json({error:'Не удалось прочитать фото. Попробуйте другой снимок JPEG, PNG или WebP.'},400);}
  const photo=await savePhoto(db,prepared.image,prepared.width,prepared.height,member.id,body.version);if(!photo)return json({error:'Партнёр уже заменил фото. Обновите страницу, чтобы посмотреть его выбор.'},409);return json({photo});
 }catch{return json({error:'Не удалось сохранить фото. Попробуйте ещё раз.'},503);}
}
