import type {Schema} from '@faji/web-ui/types';

type SavedPlan = Schema<'CustomerSavedPlanView'>;
type Recommendation = Schema<'CustomerPlanRecommendationView'>;
type RecommendationPage = Schema<'CustomerPlanRecommendationPage'>;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const minor = /^(0|[1-9][0-9]{0,18})$/;
const methods = ['paid_hold','free_reservation','ticket'] as const;
type BookingMethod = typeof methods[number];

export type PlanBookingSelection = {
  planId:string; revision:number; availabilityId:string; offeringId:string;
  businessId:string; branchId:string; guests:number; totalMinor:string;
  currency:string; startsAt:number; method:BookingMethod;
};

function validSelection(value:PlanBookingSelection):boolean {
  return [value.planId,value.availabilityId,value.offeringId,value.businessId,value.branchId].every(v=>typeof v==='string'&&uuid.test(v)) &&
    Number.isSafeInteger(value.revision)&&value.revision>0 &&
    Number.isSafeInteger(value.guests)&&value.guests>=1&&value.guests<=50 &&
    typeof value.totalMinor==='string'&&minor.test(value.totalMinor)&&Number.isSafeInteger(Number(value.totalMinor)) &&
    /^[A-Z]{3}$/.test(value.currency)&&Number.isSafeInteger(value.startsAt)&&value.startsAt>0&&methods.includes(value.method) &&
    (value.method==='free_reservation'?value.totalMinor==='0':value.totalMinor!=='0');
}

/** The URL contains only a selection hint, never authority to reserve or pay. */
export function selectionFromRecommendation(plan:SavedPlan,item:Recommendation):PlanBookingSelection|null {
  const result:PlanBookingSelection={planId:plan.id,revision:plan.revision,availabilityId:item.availabilityId,
    offeringId:item.id,businessId:item.businessId,branchId:item.branchId,guests:plan.guests,totalMinor:item.totalMinor,
    currency:item.currency,startsAt:Date.parse(item.startsAt),method:item.bookingMethod};
  if(plan.status!=='draft'||plan.currency!==item.currency||!validSelection(result))return null;
  return result;
}
export function encodePlanSelection(value:PlanBookingSelection):string {
  if(!validSelection(value))throw Error('Invalid plan selection.');
  return [value.planId,value.revision,value.availabilityId,value.offeringId,value.businessId,value.branchId,value.guests,value.totalMinor,value.currency,value.startsAt,value.method].join('~');
}
export function decodePlanSelection(token:string):PlanBookingSelection|null {
  if(token.length>260)return null;
  const parts=token.split('~');
  if(parts.length!==11)return null;
  const [planId,r,availabilityId,offeringId,businessId,branchId,g,totalMinor,currency,starts,method]=parts;
  if(!/^\d+$/.test(r)||!/^\d+$/.test(g)||!/^\d+$/.test(starts))return null;
  const value={planId,revision:Number(r),availabilityId,offeringId,businessId,branchId,guests:Number(g),totalMinor,currency,startsAt:Number(starts),method:method as BookingMethod};
  return validSelection(value)?value:null;
}

export function revalidatePlanSelection(selection:PlanBookingSelection,plan:SavedPlan,page:RecommendationPage,now=Date.now()) {
  if(plan.id!==selection.planId||plan.revision!==selection.revision||plan.status!=='draft'||plan.guests!==selection.guests||
    plan.currency!==selection.currency||selection.startsAt<=now||!minor.test(plan.budgetMinor))throw Error('Your saved plan has changed or expired. Open Saved Plans and choose an updated experience.');
  const item=page.items.find(row=>row.id===selection.offeringId&&row.availabilityId===selection.availabilityId);
  const updated=item&&selectionFromRecommendation(plan,item);
  if(!updated||encodePlanSelection(updated)!==encodePlanSelection(selection) ||
    (plan.budgetMinor!=='0'&&BigInt(selection.totalMinor)>BigInt(plan.budgetMinor))) {
    throw Error('This recommendation is no longer available at the selected price and time. Open Saved Plans and choose again.');
  }
  return {plan,item:item!};
}

export function planRequestKey(selection:PlanBookingSelection):string {
  // Same plan revision and slot represents one booking intent, even on refresh.
  return 'plan-'+selection.planId+'-'+selection.revision+'-'+selection.availabilityId;
}
export const directPlanBookingAllowed=(selection:PlanBookingSelection)=>selection.method!=='ticket';
export function planHoldInput(selection:PlanBookingSelection,guestName:string):Schema<'CustomerPlanBookingInput'> {
  if(selection.method!=='paid_hold'||!guestName.trim()||guestName.trim().length>120)throw Error('Invalid paid plan booking.');
  return {revision:selection.revision,availabilityId:selection.availabilityId,expectedTotalMinor:selection.totalMinor,guestName:guestName.trim(),requestKey:planRequestKey(selection)};
}

/** Current offering and slot are checked against the saved recommendation, not
 * the first available time. Event holds have no slot field, so require the
 * published event schedule to match its selected slot exactly. */
export function matchesPlanOffering(selection:PlanBookingSelection,offering:Schema<'OfferingDetail'>,slot?:Schema<'SlotView'>):boolean {
  if(offering.id!==selection.offeringId||offering.businessId!==selection.businessId||
    offering.branchId!==selection.branchId||offering.currency!==selection.currency)return false;
  if(selection.method==='ticket')return offering.category==='event'&&Date.parse(offering.event?.startsAt??'')===selection.startsAt;
  if(!slot||slot.id!==selection.availabilityId||slot.catalogueId!==selection.offeringId||
    Date.parse(slot.startsAt)!==selection.startsAt||slot.remaining<selection.guests||
    (slot.minParty!==undefined&&selection.guests<slot.minParty)||(slot.maxParty!==undefined&&selection.guests>slot.maxParty))return false;
  if(offering.category!=='service'&&offering.category!=='package')return false;
  if(offering.category==='package'&&(!offering.package||selection.guests<offering.package.minGuests||selection.guests>offering.package.maxGuests))return false;
  if(selection.method==='free_reservation'&&(!offering.customerReservationEnabled||offering.category!=='service'||offering.priceMinor!=='0'))return false;
  const price=offering.category==='service'?(slot.priceMinor??offering.priceMinor):offering.priceMinor;
  if(!minor.test(price))return false;
  return String(BigInt(price)*BigInt(offering.package?.pricingModel==='per_group'?1:selection.guests))===selection.totalMinor;
}
