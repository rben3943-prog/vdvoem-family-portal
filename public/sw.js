/* No page or API caching: family data always comes from the authenticated server. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let message={};try{message=event.data?.json()||{};}catch{}
 const page=/^\/#(home|budget|shopping|tasks|plans|wishes|cooking|feed)$/.test(message.url||'')?message.url.slice(2):'home';
 const url='/#'+page;
 event.waitUntil(self.registration.showNotification(message.title||'Вдвоём',{body:message.body||'В вашем пространстве есть новое.',icon:'/icon-192.png',badge:'/icon-192.png',tag:message.tag||'vdvoem-update',data:{url}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const allowed=/^\/#(home|budget|shopping|tasks|plans|wishes|cooking|feed)$/;
 const path=allowed.test(event.notification.data?.url)?event.notification.data.url:'/#home';
 const url=new URL(path,self.location.origin).href;
 event.waitUntil((async()=>{const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of windows){if(new URL(client.url).origin===self.location.origin){await client.navigate(url);return client.focus();}}return self.clients.openWindow(url);})());
});
