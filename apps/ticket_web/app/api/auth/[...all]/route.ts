import type {NextRequest} from 'next/server';
import {proxyAuth} from '@faji/web-auth/proxy';
import {ticketAuthRoute} from '../../../../lib/paths';
export const dynamic='force-dynamic';
async function handler(request:NextRequest){
 const path=request.nextUrl.pathname.slice('/api/auth/'.length),audience=request.headers.get('x-faji-auth-audience');
 if(!ticketAuthRoute(path,request.method))return Response.json({message:'This operation is unavailable.'},{status:404,headers:{'cache-control':'no-store'}});
 if(audience&&audience!=='customer'||['sign-in/email','sign-up/email'].includes(path)&&audience!=='customer')return Response.json({message:'Choose a customer account.'},{status:400,headers:{'cache-control':'no-store'}});
 if(path==='sign-up/email'){
  try{const raw=await request.clone().text();if(new TextEncoder().encode(raw).length>16384)return Response.json({message:'Request too large.'},{status:413,headers:{'cache-control':'no-store'}});const body=JSON.parse(raw);if(body.accountType!=='customer')return Response.json({message:'Choose a customer account.'},{status:400,headers:{'cache-control':'no-store'}})}catch{return Response.json({message:'Invalid request.'},{status:400,headers:{'cache-control':'no-store'}})}
 }
 return proxyAuth(request);
}
export {handler as GET,handler as POST};
