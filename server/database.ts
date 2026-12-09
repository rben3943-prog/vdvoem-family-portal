import 'server-only';
import {getDatabase} from '@netlify/database';
import {PostgresDatabase,type QueryPool} from './database-core';
let singleton:PostgresDatabase;
export function database(){return singleton??=new PostgresDatabase(getDatabase().pool as unknown as QueryPool);}
