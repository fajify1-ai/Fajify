export const dynamic='force-dynamic';
import {redirect} from 'next/navigation';
import {requireIdentity} from '@faji/web-auth/server';
import {authConfiguration,authCookies} from '@faji/web-auth/config';
import {headers} from 'next/headers';
import type {DashboardAccess} from './Console';
import Console from './Console';
import {adminView} from '../../components/admin/types';
export default async function Page({searchParams}:{searchParams:Promise<{view?:string|string[]}>}){
 const identity=await requireIdentity('/login','admin');
 if(!identity.roles.includes('platform-admin'))redirect('/access-denied');
 let access:DashboardAccess|null=null,signedOut=false;
 try{
  const incoming=await headers(),cookie=authCookies(incoming.get('cookie')??'');
  const {api,origin}=authConfiguration();
  const response=await fetch(new URL('/api/v1/admin/access/manager',api),{headers:{cookie,origin},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(response.status===401)signedOut=true;
  if(response.ok){
   const value=await response.json();
   if(value&&typeof value.canManageAdmins==='boolean'&&Array.isArray(value.scopes)&&value.scopes.every((scope:unknown)=>typeof scope==='string')&&(value.canManageAdmins?value.managerSubject===identity.subject:value.managerSubject===null))access={canManageAdmins:value.canManageAdmins,managerSubject:value.managerSubject,scopes:value.scopes};
  }
 }catch{/* Keep the fail-closed permissions error in Console; never render unverified scopes. */}
 if(signedOut)redirect('/login');
 return <Console key={JSON.stringify([identity.subject,access?.canManageAdmins,access?.scopes])} initialView={adminView((await searchParams).view)} access={access}/>;
}
