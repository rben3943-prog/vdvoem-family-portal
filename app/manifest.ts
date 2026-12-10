import type {MetadataRoute} from 'next';
export default function manifest():MetadataRoute.Manifest{return {id:'/',name:'Вдвоём — наше пространство',short_name:'Вдвоём',lang:'ru',start_url:'/',scope:'/',display:'standalone',background_color:'#f3f5ed',theme_color:'#315540',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png'},{src:'/icon-512.png',sizes:'512x512',type:'image/png'}]};}
