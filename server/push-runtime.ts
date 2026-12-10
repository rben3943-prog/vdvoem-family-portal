import 'server-only';
import * as webpush from 'web-push';
import type {PushMessage,Subscription} from './push-core';
export function pushConfigured(){return !!(process.env.WEB_PUSH_PUBLIC_KEY&&process.env.WEB_PUSH_PRIVATE_KEY&&process.env.WEB_PUSH_SUBJECT);}
export async function deliverPush(subscription:Subscription,message:PushMessage){
 if(!pushConfigured())throw new Error('Push is not configured');
 return webpush.sendNotification(subscription,JSON.stringify(message),{vapidDetails:{subject:process.env.WEB_PUSH_SUBJECT!,publicKey:process.env.WEB_PUSH_PUBLIC_KEY!,privateKey:process.env.WEB_PUSH_PRIVATE_KEY!},TTL:86400,urgency:'normal',topic:message.tag,timeout:4000});
}
