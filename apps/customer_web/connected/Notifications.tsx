"use client";
import {CustomerMore as More} from './CustomerUI';
import {transactionStatus} from "../webapp/locales/transactionStatus";
import { useCustomerLanguage } from "../webapp/store/customerLanguage";
import {useRef,useState} from 'react';
import {SupportNotices} from './Planning';
import NotificationsScreen from '../webapp/screens/NotificationsScreen';
import type {NavigateFn} from '../webapp/App';
import {usePages,platform} from '@faji/web-ui/client';
import {activityContext,activityToken,notificationPath,validResourceId,type NotificationFilter} from './activityContext';
import type {Schema} from '@faji/web-ui/types';
export default function Notifications({navigate,open}:{navigate:NavigateFn;open:(screen:string,id?:string)=>void}){
  const { locale, tr } = useCustomerLanguage();
 const [filter,setFilter]=useState<NotificationFilter>('all');
 const resource=usePages<Schema<'NotificationPage'>>(notificationPath(filter));
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 async function read(path:string){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await platform(path,{},'PUT');resource.reload();}catch(e){setError(e instanceof Error?e.message:'Unable to update notification.');}finally{lock.current=false;setBusy(false);}}
 return <NotificationsScreen navigate={navigate} liveItems={(resource.data?.items??[]).map(item=>({id:item.id,title:item.title,body:tr(item.resourceType==="reservation"?"Reservation":item.resourceType==="order"?"Order":item.resourceType==="ticket"?"Event ticket":item.resourceType)+" · "+tr(transactionStatus(item.status)),time:new Date(item.createdAt).toLocaleString(locale,{timeZone:'Africa/Lagos'}),read:!!item.readAt,canOpen:!!activityContext(item.resourceType,item.resourceId)}))} loading={resource.loading} error={error||resource.error} onRetry={resource.reload} liveFilter={filter} onFilterChange={next=>{setError('');setFilter(next);}} busy={busy} onRead={id=>{if(validResourceId(id)&&resource.data?.items.some(item=>item.id===id))void read('customer/notifications/'+encodeURIComponent(id)+'/read');}} onReadAll={()=>void read('customer/notifications/read-all')} onOpen={id=>{const item=resource.data?.items.find(row=>row.id===id);const context=item&&activityContext(item.resourceType,item.resourceId);if(context)open('activityDetail',activityToken(context));}} pagination={<><More resource={resource}/>{!resource.loading&&!resource.error&&<SupportNotices openCase={id=>open('supportCase',id)}/>}</>}/>;
}
