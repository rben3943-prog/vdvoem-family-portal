import {getDatabase} from '@netlify/database';
import {PostgresDatabase,type QueryPool} from '../../server/database-core';
import {runCalendar} from '../../server/calendar-core';
export default async()=>{await runCalendar(new PostgresDatabase(getDatabase().pool as unknown as QueryPool),'close',new Date(),async()=>{});console.log('Calendar history maintained');};
// UTC: 23:59 Moscow. History is retained for exactly 24 hours.
export const config={schedule:'59 20 * * *'};
