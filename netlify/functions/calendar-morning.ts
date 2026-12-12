import {getDatabase} from '@netlify/database';
import {PostgresDatabase,type QueryPool} from '../../server/database-core';
import {runCalendar} from '../../server/calendar-core';
import {deliverPush,pushConfigured} from '../../server/push-delivery';
export default async()=>{if(!pushConfigured())throw new Error('Calendar push is not configured');const result=await runCalendar(new PostgresDatabase(getDatabase().pool as unknown as QueryPool),'morning',new Date(),deliverPush);console.log('Calendar morning',JSON.stringify(result));};
// UTC: 09:00 Moscow, plus two retry opportunities for failed deliveries only.
export const config={schedule:'0,5,10 6 * * *'};
