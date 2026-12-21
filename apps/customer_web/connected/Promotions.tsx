"use client";
import OffersScreen from '../webapp/screens/OffersScreen';
import type {NavigateFn} from '../webapp/App';
import {usePages} from '@faji/web-ui/client';
import {CustomerState} from './LoadingFallback';
import {CustomerMore} from './CustomerUI';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
import type {Schema} from '@faji/web-ui/types';
export default function Promotions({navigate}:{navigate:NavigateFn}){
 const {tr,locale}=useCustomerLanguage();
 const resource=usePages<{items:Schema<'WebPromotion'>[];nextOffset:number|null}>('customer/promotions',true);
 return <OffersScreen navigate={navigate} livePromos={(resource.data?.items??[]).map(item=>({id:item.id,pct:tr('Merchant offer'),title:item.title,desc:item.description,expiry:tr('Ends {date}',{date:new Date(item.expires_at).toLocaleString(locale)}),gradient:['#D92D27','#9B2222'],icon:'tag'}))} status={<CustomerState loading={resource.loading} error={resource.error} empty={resource.data?.items.length===0} retry={resource.reload}/>} pagination={<CustomerMore resource={resource}/>}/>;
}
