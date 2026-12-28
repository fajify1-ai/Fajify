export const dynamic='force-dynamic';
import {redirect} from 'next/navigation';
import {requireIdentity} from '@faji/web-auth/server';
import Console from './Console';
import {adminView} from '../../components/admin/types';
export default async function Page({searchParams}:{searchParams:Promise<{view?:string|string[]}>}){
 const identity=await requireIdentity('/login','admin');
 if(!identity.roles.includes('platform-admin'))redirect('/access-denied');
 return <Console initialView={adminView((await searchParams).view)}/>;
}
