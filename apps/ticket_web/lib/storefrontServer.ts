import 'server-only';
import {authConfiguration} from '@faji/web-auth/config';
import {loadPrimaryStore,type LoadedStore,type PublicRead} from './storefrontLoad';
import {ticketRoute,validSlug} from './paths';

class PublicReadError extends Error {
 constructor(public status:number){super(status===404?'Event not found.':'Event unavailable.');}
}

/** Request-scoped, anonymous, allowlisted discovery reads only — never forward
 * a customer session or cache stock/publication status across requests. */
export async function initialPublicStore(slug:string):Promise<{initial?:LoadedStore;initialError?:string}>{
 try{
  const {api}=authConfiguration();
  const signal=AbortSignal.timeout(9000);
  const read:PublicRead=async <T>(path:string):Promise<T>=>{
   const slugPrefix='discovery/events/by-slug/';
   const isLookup=path.startsWith(slugPrefix)&&validSlug(path.slice(slugPrefix.length));
   if(!isLookup&&(!path.startsWith('discovery/')||!ticketRoute(path,'GET')))throw Error('Event unavailable.');
   const response=await fetch(new URL('/api/v1/'+path,api),{cache:'no-store',redirect:'error',signal,headers:{accept:'application/json'}});
   if(!response.ok)throw new PublicReadError(response.status);
   if(Number(response.headers.get('content-length'))>2_000_000)throw Error('Event unavailable.');
   const text=await response.text();
   if(text.length>2_000_000)throw Error('Event unavailable.');
   return JSON.parse(text) as T;
  };
  return {initial:await loadPrimaryStore(read,slug)};
 }catch(error){return {initialError:error instanceof PublicReadError&&error.status===404?'Event not found.':'Event unavailable.'};}
}
