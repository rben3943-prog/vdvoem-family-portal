import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
const base='http://127.0.0.1:5189';
const root=resolve('.wrangler/state/v3/d1');
function files(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(x=>x.isDirectory()?files(resolve(dir,x.name)):[resolve(dir,x.name)]);}
let sql;
for(const file of files(root).filter(x=>x.endsWith('.sqlite'))){const db=new DatabaseSync(file);if(db.prepare("SELECT name FROM sqlite_master WHERE name='email_sessions'").get()){sql=db;break;}db.close();}
assert.ok(sql,'Run local migrations before this test.');
const tokens=['yuvomi-1','partner-1'].map(id=>({id,token:randomBytes(32).toString('hex')}));
const hash=t=>createHash('sha256').update(t).digest('hex');
for(const t of tokens)sql.prepare('INSERT INTO email_sessions VALUES (?,?,?)').run(hash(t.token),t.id,Math.floor(Date.now()/1000)+600);
const headers=i=>({cookie:'vdvoem_session='+tokens[i].token,origin:base,'content-type':'application/json'});
const get=async i=>{const r=await fetch(base+'/api/state',{headers:headers(i)});assert.equal(r.status,200);return r.json();};
const put=(i,data,version)=>fetch(base+'/api/state',{method:'PUT',headers:headers(i),body:JSON.stringify({data,version})});
let original,changed=false;
try{
 assert.equal((await fetch(base+'/api/state')).status,401);
 assert.equal((await fetch(base+'/api/auth/request',{method:'POST',headers:{origin:'https://foreign.example','content-type':'application/json'},body:'{}'})).status,403);
 assert.equal((await fetch(base+'/api/auth/request',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({email:'a@example.com'})})).status,503);
 const owner=await get(0),partner=await get(1);original=owner.data;
 assert.equal(owner.member.id,'yuvomi-1');assert.equal(partner.member.id,'partner-1');assert.equal(partner.data.members.length,2);assert.deepEqual(owner.data,partner.data);
 const next=structuredClone(original);next.wishes.push({id:'auth-test-wish',title:'Тест авторства',createdAt:new Date().toISOString(),scope:'personal',ownerId:'yuvomi-1'});
 const created=await put(1,next,owner.version);assert.equal(created.status,200);changed=true;
 const saved=await created.json();assert.equal(saved.data.wishes.find(x=>x.id==='auth-test-wish').ownerId,'partner-1');
 const wrong=structuredClone(saved.data);wrong.wishes.find(x=>x.id==='auth-test-wish').title='Чужое изменение';assert.equal((await put(0,wrong,saved.version)).status,403);
 const removed=structuredClone(saved.data);removed.wishes=removed.wishes.filter(x=>x.id!=='auth-test-wish');assert.equal((await put(0,removed,saved.version)).status,403);
 assert.equal((await put(1,removed,saved.version)).status,200);changed=false;
 const logout=await fetch(base+'/api/auth/logout',{method:'POST',headers:headers(1)});assert.equal(logout.status,200);assert.match(logout.headers.get('set-cookie'),/HttpOnly/);assert.equal((await fetch(base+'/api/state',{headers:headers(1)})).status,401);
 console.log('PASS: both sessions access the same household; new wishes assigned to actual author; partner wishes protected; anonymous/foreign requests rejected; logout revokes access; unconfigured mail fails closed.');
}finally{
 if(changed){const state=await get(1);await put(1,original,state.version);}
 for(const t of tokens)sql.prepare('DELETE FROM email_sessions WHERE token_hash=?').run(hash(t.token));sql.close();
}
