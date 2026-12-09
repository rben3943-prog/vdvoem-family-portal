import {familyMembers} from './family-members';
import type {Database} from './database-core';

export type AuthMember={id:string;name:string;emailHash:string;color?:string};
export type AuthConfig={enabled:boolean;pepper:string;apiKey:string;sender:string};
type Challenge={member_id:string;code_hash:string;expires_at:number;attempts:number;used:number;ready:number};
export class AuthError extends Error {constructor(public status:number,message:string){super(message);}}
export async function digest(value:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');}
export const normalizeEmail=(value:string)=>value.trim().toLowerCase();
export const publicMember=(m:AuthMember)=>({id:m.id,name:m.name,color:m.color});
export async function memberForEmail(email:string,members:readonly AuthMember[]=familyMembers){const hash=await digest(normalizeEmail(email));return members.find(m=>m.emailHash===hash)||null;}
export const randomToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
function randomCode(){let n:number;do{n=crypto.getRandomValues(new Uint32Array(1))[0];}while(n>=4294000000);return String(n%1000000).padStart(6,'0');}
async function codeHash(pepper:string,id:string,code:string){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pepper),{name:'HMAC',hash:'SHA-256'},false,['sign']);return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(id+':'+code))),b=>b.toString(16).padStart(2,'0')).join('');}
function equal(a:string,b:string){if(a.length!==b.length)return false;let difference=0;for(let i=0;i<a.length;i++)difference|=a.charCodeAt(i)^b.charCodeAt(i);return difference===0;}
export async function sendBrevo(config:AuthConfig,email:string,code:string){
 const r=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',signal:AbortSignal.timeout(15000),headers:{'content-type':'application/json','api-key':config.apiKey},body:JSON.stringify({sender:{name:'Вдвоём',email:config.sender},to:[{email}],subject:'Ваш код входа во «Вдвоём»',textContent:`Код входа: ${code}\n\nОн действует 10 минут и подходит для одного входа.\nЕсли вы не запрашивали код, просто проигнорируйте письмо.`})});
 if(!r.ok)throw new AuthError(503,'Не удалось отправить письмо. Попробуйте позже.');
}
export class EmailAuth {
 constructor(private db:Database,private config:AuthConfig,private members:readonly AuthMember[]=familyMembers,private deliver=sendBrevo,private now=()=>Math.floor(Date.now()/1000)){}
 private configured(){if(!this.config.enabled||this.config.pepper.length<32||!this.config.apiKey||!this.config.sender)throw new AuthError(503,'Вход по почте ещё подключается. Попробуйте позже.');}
 private async limit(key:string,max:number,seconds:number){const now=this.now();const bucket=Math.floor(now/seconds);const hash=await digest(key+':'+bucket);const row=await this.db.prepare('INSERT INTO auth_limits (key,count,expires_at) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=auth_limits.count+1 WHERE auth_limits.count<? RETURNING count').bind(hash,(bucket+1)*seconds,max).first();if(!row)throw new AuthError(429,'Слишком много попыток. Подождите немного и попробуйте снова.');}
 async request(emailValue:unknown,ip:string){
  this.configured();if(typeof emailValue!=='string'||emailValue.length>254||!/^\S+@\S+\.\S+$/.test(emailValue.trim()))throw new AuthError(400,'Проверьте адрес почты.');
  const email=normalizeEmail(emailValue);const now=this.now();
  await this.limit('send-ip:'+ip,10,600);
  const member=await memberForEmail(email,this.members);const id=randomToken();
  if(!member)return {challenge:id};
  await this.limit('send-global',80,86400);
  await this.limit('send-member-minute:'+member.id,1,60);await this.limit('send-member-hour:'+member.id,6,3600);
  await this.db.batch([this.db.prepare('DELETE FROM email_challenges WHERE expires_at<?').bind(now-86400),this.db.prepare('DELETE FROM email_sessions WHERE expires_at<?').bind(now),this.db.prepare('DELETE FROM auth_limits WHERE expires_at<?').bind(now)]);
  const code=randomCode();const hash=await codeHash(this.config.pepper,id,code);
  await this.db.prepare('INSERT INTO email_challenges (id,member_id,code_hash,expires_at) VALUES (?,?,?,?)').bind(id,member.id,hash,now+600).run();
  try{await this.deliver(this.config,email,code);await this.db.prepare('UPDATE email_challenges SET ready=1 WHERE id=?').bind(id).run();}
  catch{await this.db.prepare('UPDATE email_challenges SET used=1 WHERE id=?').bind(id).run();throw new AuthError(503,'Не удалось отправить письмо. Попробуйте позже.');}
  return {challenge:id};
 }
 async verify(id:unknown,code:unknown,ip:string){
  this.configured();await this.limit('verify-ip:'+ip,30,600);
  if(typeof id!=='string'||!(/^[a-f0-9]{64}$/.test(id))||typeof code!=='string'||!(/^\d{6}$/.test(code)))throw new AuthError(400,'Введите шестизначный код из письма.');
  const now=this.now();
  // The atomic attempt increment caps parallel guesses as well as sequential ones.
  const row=await this.db.prepare('UPDATE email_challenges SET attempts=attempts+1 WHERE id=? AND used=0 AND ready=1 AND expires_at>? AND attempts<5 RETURNING member_id,code_hash,expires_at,attempts,used,ready').bind(id,now).first<Challenge>();
  if(!row||!equal(await codeHash(this.config.pepper,id,code),row.code_hash))throw new AuthError(400,'Код неверный или истёк. Запросите новый, если нужно.');
  const member=this.members.find(m=>m.id===row.member_id);if(!member)throw new AuthError(403,'Нет доступа к пространству.');
  const result=await this.db.prepare('UPDATE email_challenges SET used=1 WHERE id=? AND used=0 AND expires_at>?').bind(id,now).run();
  if(result.meta.changes!==1)throw new AuthError(400,'Этот код уже использован. Запросите новый.');
  const token=randomToken();await this.db.prepare('INSERT INTO email_sessions (token_hash,member_id,expires_at) VALUES (?,?,?)').bind(await digest(token),member.id,now+30*86400).run();
  return {token,member:publicMember(member)};
 }
 async session(token:string|null){if(!token||!(/^[a-f0-9]{64}$/.test(token)))return null;const row=await this.db.prepare('SELECT member_id FROM email_sessions WHERE token_hash=? AND expires_at>?').bind(await digest(token),this.now()).first<{member_id:string}>();return row?this.members.find(m=>m.id===row.member_id)||null:null;}
 async logout(token:string|null){if(token&&/^[a-f0-9]{64}$/.test(token))await this.db.prepare('DELETE FROM email_sessions WHERE token_hash=?').bind(await digest(token)).run();}
}
