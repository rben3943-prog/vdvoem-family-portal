import type {Database} from './database-core';
export type PhotoInfo={width:number;height:number;version:number;updated_at:string;updated_by:string};
export async function photoInfo(db:Database){return db.prepare('SELECT width,height,version,updated_at,updated_by FROM home_photo WHERE id=?').bind('home').first<PhotoInfo>();}
export async function savePhoto(db:Database,image:Buffer,width:number,height:number,memberId:string,version:number){
 return db.prepare('INSERT INTO home_photo (id,image_base64,width,height,version,updated_by,updated_at) SELECT ?,?,?,?,1,?,? WHERE ?=0 OR EXISTS (SELECT 1 FROM home_photo WHERE id=?) ON CONFLICT(id) DO UPDATE SET image_base64=EXCLUDED.image_base64,width=EXCLUDED.width,height=EXCLUDED.height,version=home_photo.version+1,updated_by=EXCLUDED.updated_by,updated_at=EXCLUDED.updated_at WHERE home_photo.version=? RETURNING width,height,version,updated_at,updated_by').bind('home',image.toString('base64'),width,height,memberId,new Date().toISOString(),version,'home',version).first<PhotoInfo>();
}
