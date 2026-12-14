import {currentMember,mutationError} from '../../../server/auth-runtime';
import {database} from '../../../server/database';
import {getCooking,saveCooking} from '../../../server/cooking-core';
import {defaultCooking,validCooking,type CookingState} from '../../cooking-data';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Cache-Control':'private, no-store','Content-Type':'application/json'}});
export async function GET(){const member=await currentMember();if(!member)return json({error:'Войдите, чтобы открыть готовку.'},401);try{return json(await getCooking(database(),defaultCooking(),member.id));}catch{return json({error:'Не удалось загрузить продукты. Попробуйте ещё раз.'},503);}}
export async function PUT(request:Request){
 const blocked=mutationError(request);if(blocked)return blocked;
 const member=await currentMember();if(!member)return json({error:'Сессия закончилась. Войдите снова.'},401);
 if(!request.headers.get('content-type')?.includes('application/json'))return json({error:'Ожидается JSON.'},415);
 const text=await request.text();if(text.length>16000)return json({error:'Слишком большой запрос.'},413);
 let body;try{body=JSON.parse(text);}catch{return json({error:'Проверьте выбор продуктов.'},400);}
 if(!body||!Number.isSafeInteger(body.version)||body.version<1||!validCooking(body.data))return json({error:'Проверьте продукты, порции и бюджет.'},400);
 const s=body.data;const data:CookingState={pantry:s.pantry,excluded:s.excluded,likes:s.likes,mode:s.mode,budget:s.budget,servings:s.servings,maxMinutes:s.maxMinutes};
 try{const result=await saveCooking(database(),data,body.version,member.id);return result?json(result):json({error:'Выбор уже изменён на другом устройстве. Обновите продукты и выберите снова.'},409);}catch{return json({error:'Не удалось сохранить выбор. Повторите попытку.'},503);}
}
