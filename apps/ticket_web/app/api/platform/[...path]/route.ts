import type {NextRequest} from 'next/server';
import {platformProxy} from '@faji/web-ui/server';
import {authConfiguration,authCookies} from '@faji/web-auth/config';
import {ticketRoute,validSlug,uuidPattern} from '../../../../lib/paths';
export const dynamic='force-dynamic';
const secure={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'};
function fail(message:string,status:number){return Response.json({message},{status,headers:secure});}
async function authorizedTicketIntent(request:NextRequest,id:string){
 const {api}=authConfiguration();const cookie=authCookies(request.headers.get('cookie')??'');
 if(!cookie)return 401;
 let offset=0;
 for(let page=0;page<20;page++){
  const response=await fetch(new URL('/api/v1/customer/paid-holds?limit=50&offset='+offset,api),{headers:{cookie},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!response.ok)return response.status===401||response.status===403?response.status:503;
  const data=await response.json();if(!Array.isArray(data.items))return 503;
  const match=data.items.find((hold:{paymentIntentId?:string})=>hold.paymentIntentId===id);
  if(match)return match.kind==='ticket'?200:404;
  if(!Number.isSafeInteger(data.nextOffset)||data.nextOffset<=offset)return 404;
  offset=data.nextOffset;
 }
 return 404;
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
