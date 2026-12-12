export type Member={id:string;name:string;color?:string};
export type Item={id:string;title:string;done?:boolean;completedAt?:string;note?:string;quantity?:string;category?:string;link?:string;list?:string;ownerId?:string;scope?:'personal'|'shared';amount?:number|null;type?:'income'|'expense';date?:string;time?:string;due?:string;location?:string;target?:number;saved?:number;createdAt:string};
export type Collection='shopping'|'tasks'|'plans'|'expenses'|'goals'|'wishes';
export type Household={profile:{name:string};members:Member[];shopping:Item[];tasks:Item[];plans:Item[];expenses:Item[];goals:Item[];wishes:Item[];shoppingCategories:{name:string;icon?:string}[];budgetCategories:{name:string;type:string;key:string}[];importedAt:string};
export const collections:Collection[]=['shopping','tasks','plans','expenses','goals','wishes'];
export function validatePayload(raw:unknown):raw is Household {
 if(!raw||typeof raw!=='object')return false;const v=raw as Household;
 for(const key of collections){if(!Array.isArray(v[key])||v[key].length>2000)return false;const ids=new Set();
  for(const x of v[key]){if(!x||typeof x!=='object'||typeof x.id!=='string'||x.id.length>100||ids.has(x.id)||typeof x.title!=='string'||!x.title.trim()||x.title.length>160||typeof x.createdAt!=='string')return false;ids.add(x.id);
   if(x.note!==undefined&&(typeof x.note!=='string'||x.note.length>3000))return false;
   if(x.done!==undefined&&typeof x.done!=='boolean')return false;
   for(const field of ['amount','saved','target'] as const){if(x[field]!=null&&(!Number.isFinite(x[field])||x[field]!<0||x[field]!>100000000))return false;}
   if(x.link){try{const u=new URL(x.link);if(!['https:','http:'].includes(u.protocol)||u.username||u.password||x.link.length>2048)return false;}catch{return false;}}
   for(const field of ['date','due'] as const){if(x[field]&&(!/^\d{4}-\d{2}-\d{2}$/.test(x[field]!)||!Number.isFinite(Date.parse(x[field]!))))return false;}
   if(x.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time))return false;
   if(key==='wishes'&&!['personal','shared'].includes(x.scope||''))return false;
   if(key==='expenses'&&!['expense','income'].includes(x.type||''))return false;
   for(const field of ['quantity','category','ownerId','location','list'] as const){if(x[field]!==undefined&&(typeof x[field]!=='string'||x[field]!.length>200))return false;}
  }
 }return true;
}
