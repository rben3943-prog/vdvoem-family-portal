export type QueryResult={rows:Record<string,unknown>[];rowCount:number|null};
export type QueryClient={query:(sql:string,params?:unknown[])=>Promise<QueryResult>};
export type QueryPool=QueryClient&{connect:()=>Promise<QueryClient&{release:()=>void}>};
export interface Statement {bind(...values:unknown[]):Statement;first<T=Record<string,unknown>>():Promise<T|null>;run():Promise<{meta:{changes:number}}>}
export interface Database {prepare(sql:string):Statement;batch(statements:Statement[]):Promise<unknown[]>}
export function postgresSql(sql:string){let i=0;return sql.replace(/\?/g,()=>'$'+(++i));}
class Prepared implements Statement {
 constructor(readonly sql:string,readonly db:PostgresDatabase,readonly values:unknown[]=[]){ }
 bind(...values:unknown[]){return new Prepared(this.sql,this.db,values);}
 async first<T=Record<string,unknown>>(){const result=await this.db.pool.query(this.sql,this.values);return (result.rows[0] as T)||null;}
 async run(){const result=await this.db.pool.query(this.sql,this.values);return {meta:{changes:result.rowCount||0}};}
}
export class PostgresDatabase implements Database {
 constructor(readonly pool:QueryPool){}
 prepare(sql:string){return new Prepared(postgresSql(sql),this);}
 async batch(statements:Statement[]){const client=await this.pool.connect();try{await client.query('BEGIN');const results=[];for(const s of statements){if(!(s instanceof Prepared)||s.db!==this)throw Error('Invalid database statement');const r=await client.query(s.sql,s.values);results.push({meta:{changes:r.rowCount||0}});}await client.query('COMMIT');return results;}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}}
}
