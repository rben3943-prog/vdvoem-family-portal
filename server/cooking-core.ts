import type {Database} from './database-core';
import type {CookingState} from '../app/cooking-data';
type Row={payload:string;version:number;updated_at:string};
export async function getCooking(db:Database,defaults:CookingState,member:string){
 await db.prepare('INSERT INTO cooking_settings (id,payload,version,updated_by,updated_at) VALUES (?,?,1,?,?) ON CONFLICT(id) DO NOTHING').bind('home',JSON.stringify(defaults),member,new Date().toISOString()).run();
 const row=await db.prepare('SELECT payload,version,updated_at FROM cooking_settings WHERE id=?').bind('home').first<Row>();
 if(!row)throw Error('Cooking settings missing');return {data:JSON.parse(row.payload) as CookingState,version:row.version,updatedAt:row.updated_at};
}
export async function saveCooking(db:Database,data:CookingState,version:number,member:string){
 const stamp=new Date().toISOString();const row=await db.prepare('UPDATE cooking_settings SET payload=?,version=version+1,updated_by=?,updated_at=? WHERE id=? AND version=? RETURNING version').bind(JSON.stringify(data),member,stamp,'home',version).first<{version:number}>();
 return row?{data,version:row.version,updatedAt:stamp}:null;
}
