'use client';
import {money,useResource} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import type {NavigateFn} from '../webapp/App';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
import {CustomerState as State} from './LoadingFallback';
import BookingFlow from './BookingFlow';
import {decodePlanSelection,directPlanBookingAllowed,revalidatePlanSelection} from './planBookingContext';

export default function PlanBookingReview({token,navigate,open}:{token:string;navigate:NavigateFn;open:(screen:string,id?:string)=>void}) {
  const {tr,locale}=useCustomerLanguage();
  const selection=decodePlanSelection(token);
  const plan=useResource<Schema<'CustomerSavedPlanView'>>(selection?'plans/'+selection.planId:null);
  const suggestions=useResource<Schema<'CustomerPlanRecommendationPage'>>(selection?'plans/'+selection.planId+'/recommendations':null);
  let error='';
  if(!selection) error='This plan selection is unavailable. Open Saved Plans and choose again.';
  else if(plan.data&&suggestions.data) {
    try{revalidatePlanSelection(selection,plan.data,suggestions.data);}
    catch(reason){error=reason instanceof Error?reason.message:'Plan unavailable.';}
  }
  if(error||plan.error||suggestions.error||!plan.data||!suggestions.data||!selection)
    return <main className="faji-stack p-5">
      <button className="faji-outline" onClick={()=>open('savedPlans')}>{tr('My plans')}</button>
      <State loading={!error&&(plan.loading||suggestions.loading)} error={error||plan.error||suggestions.error}
        retry={error?undefined:()=>{plan.reload();suggestions.reload();}}/>
    </main>;
  if(!directPlanBookingAllowed(selection))return <main className="faji-stack p-5">
    <button className="faji-outline" onClick={()=>open('savedPlans')}>{tr('My plans')}</button>
    <article className="faji-card"><h1>{tr('Review your event recommendation')}</h1>
      <h2>{suggestions.data.items.find(item=>item.availabilityId===selection.availabilityId&&item.id===selection.offeringId)?.name}</h2>
      <p>{new Date(selection.startsAt).toLocaleString(locale,{timeZone:'Africa/Lagos',dateStyle:'medium',timeStyle:'short'})} (Lagos)</p>
      <p>{tr('{count} guests',{count:selection.guests})} · {money(selection.totalMinor,selection.currency)}</p>
      <p role="status">{tr('Ticket checkout cannot hold this exact planning slot or revision. No ticket has been reserved. Review the current event and choose your tickets separately.')}</p>
      <button className="faji-primary" onClick={()=>open('eventDetail',selection.offeringId)}>{tr('View current event')}</button>
    </article>
  </main>;
  return <BookingFlow key={token} id={selection.offeringId} mode="checkout" navigate={navigate} open={open}
    planSelection={selection}/>;
}
