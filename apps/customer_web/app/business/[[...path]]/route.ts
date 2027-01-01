import type {NextRequest} from 'next/server';
import {legacyBusinessDestination} from '../../../unified/business-redirect';
export const dynamic='force-dynamic';
async function handler(request:NextRequest,{params}:{params:Promise<{path?:string[]}>}){
 const target=legacyBusinessDestination((await params).path??[],request.nextUrl.searchParams);
 const headers={'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'};
 if(!target)return new Response('Not found',{status:404,headers});
 return new Response(null,{status:307,headers:{...headers,location:target.toString()}});
}
export {handler as GET,handler as HEAD};
