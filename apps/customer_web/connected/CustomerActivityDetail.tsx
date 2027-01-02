'use client';
import {useResource,money} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
import {transactionStatus} from '../webapp/locales/transactionStatus';
import {CustomerState as State} from './LoadingFallback';
import {activityPath,parseActivityToken} from './activityContext';

export default function CustomerActivityDetail({token,open}:{token:string;open:(screen:string,id?:string)=>void}){
 const {locale,tr}=useCustomerLanguage();
 const context=parseActivityToken(token);
 const resource=useResource<Schema<'ReservationView'>|Schema<'OrderDetail'>>(context?activityPath(context):null);
 const record=resource.data?.id===context?.id?resource.data:null;
 return <main className="faji-stack mx-auto max-w-[920px] p-5">
  <button className="faji-outline" onClick={()=>open('notifications')}>{tr('Notifications')}</button>
  <h1>{tr(context?.kind==='reservation'?'Reservation':context?.kind==='order'?'Order':'Activity')}</h1>
  <State loading={!!context&&resource.loading} error={!context?'Invalid activity link.':resource.error||(!record&&!resource.loading?'This activity is unavailable.':'')} retry={context?resource.reload:undefined}>
   {record&&context&&<article className="faji-card faji-stack">
    <p>{tr(transactionStatus(record.status))}</p>
    <p>{tr('Created {date}',{date:new Date(record.createdAt).toLocaleString(locale,{timeZone:'Africa/Lagos'})})}</p>
    {'guests' in record?<p>{tr('{count} guests',{count:record.guests})}</p>:<><p>{money(record.totalMinor,record.currency)}</p><p>{tr('Items')}: {record.items.reduce((sum,item)=>sum+item.quantity,0)}</p></>}
    <p className="text-sm [overflow-wrap:anywhere]">{tr('Reference')}: {record.id}</p>
    <button className="faji-outline" onClick={()=>open('help',token)}>{tr('Contact support')}</button>
    <button className="faji-primary" onClick={()=>open('myTickets')}>{tr('Bookings & tickets')}</button>
   </article>}
  </State>
 </main>;
}
