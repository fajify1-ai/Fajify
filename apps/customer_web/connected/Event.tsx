'use client';
import {CustomerState as State} from './LoadingFallback';
import { useCustomerLanguage } from "../webapp/store/customerLanguage";
import EventDetailScreen from '../webapp/screens/EventDetailScreen';
import type {NavigateFn} from '../webapp/App';
import {money,useResource} from '@faji/web-ui/client';
import {validTicketClasses,type TicketClasses} from './ticketCheckout';
import type {Schema} from '@faji/web-ui/types';
export default function Event({id,navigate,open}:{id:string;navigate:NavigateFn;open:(screen:string,id?:string)=>void}){
  const { locale, tr } = useCustomerLanguage();
 const item=useResource<Schema<'OfferingDetail'>>(`discovery/offerings/${id}`),availability=useResource<{data:Schema<'WebEventAvailability'>}>(`discovery/events/${id}/availability`);
 const classes=useResource<TicketClasses>('discovery/events/'+id+'/ticket-classes');
 if(!item.data)return <State loading={item.loading} error={item.error} retry={item.reload}/>;
 const detail=item.data;if(!detail.event)return <State error="This offering does not have a published event schedule."/>;
 const inventory=availability.data?.data;
 const tiers=validTicketClasses(classes.data)?classes.data:null;
 const active=tiers?.items.filter(row=>row.active)??[];
 const selling=active.filter(row=>row.remaining>0);
 const min=selling.reduce<number|null>((min,row)=>min===null?Number(row.priceMinor):Math.min(min,Number(row.priceMinor)),null);
 const priceLabel=tiers&&!tiers.legacy?(min===null?tr('Sold out'):tr('From')+' '+money(min,'NGN')):undefined;
 return <EventDetailScreen id={id} navigate={navigate} remaining={inventory?.remaining??0} ticketPriceLabel={priceLabel??(!tiers?tr('Price unavailable'):undefined)} liveEvent={{id,title:detail.name,restaurantId:detail.branchId,restaurantName:detail.branchName,date:new Date(detail.event.startsAt).toLocaleString(locale,{timeZone:'Africa/Lagos',timeZoneName:'short'}),guests:inventory?.issued??0,maxGuests:inventory?.capacity??detail.event.maxGuests,ticketPrice:tiers?.legacy?Number(detail.priceMinor)/100:(min??0)/100,image:detail.media[0]?.url??'',host:detail.businessName,hostAvatar:'',description:detail.description??detail.name,attendees:[]}} actions={<div className="connected-adapter faji-stack"><State loading={availability.loading||classes.loading} error={availability.error||classes.error||(!classes.loading&&!tiers?'Ticket classes unavailable.':'')} retry={()=>{availability.reload();classes.reload()}}/>{tiers&&!tiers.legacy&&active.length>0&&<ul className="customer-ticket-class-options">{active.map(row=><li key={row.id}><span><strong>{row.name}</strong><small>{row.remaining} {tr('left')}</small></span><strong>{money(row.priceMinor,'NGN')}</strong></li>)}</ul>}<p>{tr("Availability includes temporary holds. Only backend confirmation and a server-issued ticket grant admission.")}</p><button className="faji-primary" disabled={!inventory||inventory.remaining<1||!tiers||(!tiers.legacy&&!selling.length)} onClick={()=>open('checkout',id)}>{tr("Get tickets")}</button></div>}/>;
}
