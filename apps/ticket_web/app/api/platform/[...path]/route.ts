import type {NextRequest} from 'next/server';
import {platformProxy} from '@faji/web-ui/server';
import {authConfiguration,authCookies} from '@faji/web-auth/config';
import {ticketRoute,validSlug,uuidPattern} from '../../../../lib/paths';
export const dynamic='force-dynamic';
const secure={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
function fail(message:string,status:number){return Response.json({message},{status,headers:secure});}
async function authorizedTicketIntent(request:NextRequest,id:string){
 const {api}=authConfiguration();const cookie=authCookies(request.headers.get('cookie')??'');if(!cookie)return 401;
 const response=await fetch(new URL('/api/v1/customer/payments/'+id+'/ticket-scope',api),{headers:{cookie},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!response.ok)return [401,403,404].includes(response.status)?response.status:503;
 const data=await response.json();return data?.ticket===true?200:503;
}
async function handler(request:NextRequest){
 const path=request.nextUrl.pathname.slice('/api/platform/'.length);
 if(request.method==='GET'&&path.startsWith('discovery/events/by-slug/')){
  try{
   const slug=path.slice('discovery/events/by-slug/'.length).toLowerCase();
   if(!validSlug(slug))return fail('Event not found.',404);
   const {api}=authConfiguration();const result=await fetch(new URL('/api/v1/discovery/events/by-slug/'+slug,api),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!result.ok)return fail(result.status===404?'Event not found.':'Event unavailable.',result.status===404?404:503);
   const body=await result.json();
   if(!validSlug(body.slug)||!uuidPattern.test(body.eventId)||!Array.isArray(body.relatedEvents??[])||(body.relatedEvents??[]).length>12)return fail('Event unavailable.',503);
   return Response.json({slug:body.slug,eventId:body.eventId,relatedEvents:(body.relatedEvents??[]).filter((e:{slug?:string,eventId?:string})=>validSlug(e.slug)&&typeof e.eventId==='string'&&uuidPattern.test(e.eventId)).map((e:{slug:string,eventId:string})=>({slug:e.slug,eventId:e.eventId}))},{headers:secure});
  }catch{return fail('Event unavailable.',503)}
 }
 if(request.method==='GET'&&/^discovery\/events\/[0-9a-f-]{36}\/artwork$/i.test(path)){
  try{
   const id=path.split('/')[2];if(!uuidPattern.test(id))return fail('Event not found.',404);
   const {api}=authConfiguration();
   const result=await fetch(new URL('/api/v1/discovery/events/'+id+'/artwork',api),{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!result.ok)return fail('Event artwork unavailable.',result.status===404?404:503);
   const max=675000;
   if(result.headers.get('content-type')?.split(';')[0]!=='image/jpeg'||Number(result.headers.get('content-length'))>max)return fail('Event artwork unavailable.',503);
   const body=await result.arrayBuffer();
   if(!body.byteLength||body.byteLength>max)return fail('Event artwork unavailable.',503);
   return new Response(body,{headers:{...secure,'content-type':'image/jpeg'}});
  }catch{return fail('Event artwork unavailable.',503)}
 }
 if(!ticketRoute(path,request.method))return fail('This operation is unavailable.',404);
 try{
  if(path==='customer/paid-holds'&&request.method==='POST'){
   const raw=await request.clone().text();if(new TextEncoder().encode(raw).length>65536)return fail('Request too large.',413);const body=JSON.parse(raw);if(body?.kind!=='ticket')return fail('Only ticket purchases are supported here.',400);
  }
  if(path.startsWith('customer/payments/')){
   const id=path.split('/')[2];const status=await authorizedTicketIntent(request,id);
   if(status!==200)return fail(status===401?'Sign in to continue.':'Ticket payment unavailable.',status);
  }
  return platformProxy(request,'customer');
 }catch{return fail('Ticket service unavailable.',503)}
}
export {handler as GET,handler as POST};
