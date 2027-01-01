import 'server-only';
import {authConfiguration,authCookies} from './config';
import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
async function identityResponse(cookie:string,admin=false){
 const {api}=authConfiguration();
 return fetch(new URL(admin?'/api/v1/auth/admin-session':'/api/v1/auth/me',api),{headers:{cookie},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
}
export interface ServerIdentity {subject:string;roles:string[];accountType:'customer'|'business'|'admin'|null;merchantAssignments?:{grantId:string;businessId:string;branchId:string;businessName:string;branchName:string;roleName:string;permissions:string[];expiresAt:string|null}[];doorEvents?:{grantId:string;businessId:string;branchId:string;eventId:string;businessName:string;branchName:string;eventName:string;startsAt:string;endsAt:string}[];memberships?:{resourceType:'business';resourceId:string;role:'owner'|'manager'|'staff';status:'pending'|'approved'|'rejected'}[];}
/** Resume only a server-validated session; anonymous presentation needs no API configuration. */
export async function optionalIdentity(){
 const incoming=await headers(),cookie=authCookies(incoming.get('cookie')??'');
 if(!cookie)return null;
 try{const response=await identityResponse(cookie);return response.ok?await response.json() as ServerIdentity:null;}catch{return null;}
}
export async function requireIdentity(loginPath:'/login'|'/login?returnTo=%2Fride'|`/login?returnTo=%2Freceipts%2F${string}`|'/business/login'='/login',accountType:'customer'|'business'|'admin'='customer',otherExperience='/access-denied'){
 const incoming=await headers();
 const cookie=authCookies(incoming.get('cookie')??'');
 if(!cookie)redirect(loginPath);
 const response=await identityResponse(cookie,accountType==='admin');
 if(response.status===401)redirect(loginPath);
 if(response.status===403)redirect(accountType==='admin'?loginPath:'/access-denied');
 if(!response.ok)throw new Error('Session validation unavailable');
 const identity=await response.json() as ServerIdentity;
 if(identity.accountType!==accountType)redirect(otherExperience);
 return identity;
}
