"use client";
import {CustomerMore as More} from './CustomerUI';
import {transactionStatus} from "../webapp/locales/transactionStatus";
import { useCustomerLanguage } from "../webapp/store/customerLanguage";
import {useState} from 'react';
import {SupportNotices} from './Planning';
import NotificationsScreen from '../webapp/screens/NotificationsScreen';
import type {NavigateFn} from '../webapp/App';
import {usePages,platform} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
export default function Notifications({navigate}:{navigate:NavigateFn}){
  const { locale, tr } = useCustomerLanguage();
 const resource=usePages<Schema<'NotificationPage'>>('customer/notifications');
 const [error,setError]=useState('');
 return <NotificationsScreen navigate={navigate} liveItems={(resource.data?.items??[]).map(item=>({id:item.id,title:item.title,body:tr(item.resourceType==="reservation"?"Reservation":item.resourceType==="order"?"Order":item.resourceType==="ticket"?"Event ticket":item.resourceType)+" · "+tr(transactionStatus(item.status)),time:new Date(item.createdAt).toLocaleString(locale,{timeZone:'Africa/Lagos'}),read:!!item.readAt}))} loading={resource.loading} error={error||resource.error} onRetry={resource.reload} onRead={id=>{setError('');void platform(`customer/notifications/${id}/read`,{},'PUT').then(resource.reload).catch(e=>setError(e instanceof Error?e.message:"Unable to mark notification as read."));}} onReadAll={()=>{setError('');void platform(`customer/notifications/read-all`,{},'PUT').then(resource.reload).catch(e=>setError(e instanceof Error?e.message:"Unable to mark notifications as read."));}} pagination={<><More resource={resource}/>{!resource.loading&&!resource.error&&<SupportNotices/>}</>}/>;
}
