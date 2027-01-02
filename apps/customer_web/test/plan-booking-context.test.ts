import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Schema} from '@faji/web-ui/types';
import {decodePlanSelection,directPlanBookingAllowed,encodePlanSelection,matchesPlanOffering,planHoldInput,planRequestKey,revalidatePlanSelection,selectionFromRecommendation} from '../connected/planBookingContext';

const id=(n:number)=>String(n).repeat(8)+'-1111-4111-8111-'+String(n).repeat(12);
const plan:Schema<'CustomerSavedPlanView'>={id:id(1),revision:2,occasion:'Date',budgetMinor:'10000000',currency:'NGN',guests:3,
  startsAfter:'2035-01-01T15:00:00Z',startsBefore:'2035-01-02T00:00:00Z',categories:['service'],attributes:[],status:'draft',createdAt:'2034-01-01T00:00:00Z'};
const item:Schema<'CustomerPlanRecommendationView'>={id:id(2),availabilityId:id(3),businessId:id(4),branchId:id(5),name:'Fixture plan',category:'service',startsAt:'2035-01-01T18:00:00Z',totalMinor:'900000',currency:'NGN',score:1,reasons:[],bookingStatus:'revalidation_required',bookingMethod:'paid_hold'};
const now=Date.parse('2034-12-31T20:00:00Z');
const page=(...items:typeof item[]):Schema<'CustomerPlanRecommendationPage'>=>({items,evaluatedAt:new Date(now).toISOString(),alternatives:[]});
const offering:Schema<'OfferingDetail'>={id:item.id,businessId:item.businessId,branchId:item.branchId,businessName:'Fixture',branchName:'Venue',address:null,name:item.name,description:null,category:'service',priceMinor:'300000',currency:'NGN',media:[],event:null,package:null,customerReservationEnabled:false,customerOrderEnabled:false};
const slot:Schema<'SlotView'>={id:item.availabilityId,catalogueId:item.id,startsAt:item.startsAt,endsAt:'2035-01-01T20:00:00Z',remaining:3,minParty:1,maxParty:4,priceMinor:'300000'};

test('the clicked recommendation retains exact offering, slot, party, price and revision through the URL',()=>{
  const selection=selectionFromRecommendation(plan,item)!;
  assert.deepEqual(decodePlanSelection(encodePlanSelection(selection)),selection);
  assert.equal(decodePlanSelection('pretend'),null);
  assert.equal(decodePlanSelection(encodePlanSelection(selection).replace('~3~900000','~51~900000')),null);
  const payload=planHoldInput(selection,' Fixture guest ');
  assert.deepEqual(payload,{revision:2,availabilityId:item.availabilityId,expectedTotalMinor:'900000',guestName:'Fixture guest',requestKey:planRequestKey(selection)});
  assert.ok(payload.requestKey.length<=100);
  assert.equal(planRequestKey(decodePlanSelection(encodePlanSelection(selection))!),payload.requestKey);
});

test('revalidation refuses stale plan revision, guest count, price, slot, location and budget',()=>{
  const selection=selectionFromRecommendation(plan,item)!;
  assert.equal(revalidatePlanSelection(selection,plan,page({...item,availabilityId:id(6)},item),now).item.availabilityId,item.availabilityId);
  for(const altered of [{...plan,revision:3},{...plan,guests:2},{...plan,status:'archived' as const},{...plan,budgetMinor:'1'}]){
    assert.throws(()=>revalidatePlanSelection(selection,altered,page(item),now));
  }
  for(const changed of [{...item,availabilityId:id(6)},{...item,branchId:id(6)},{...item,totalMinor:'900001'},{...item,startsAt:'2035-01-01T19:00:00Z'}]){
    assert.throws(()=>revalidatePlanSelection(selection,plan,page(changed),now));
  }
  assert.throws(()=>revalidatePlanSelection(selection,plan,page(item),selection.startsAt));
  assert.throws(()=>revalidatePlanSelection(selection,plan,page(),now));
});

test('only the exact current slot and price/party are eligible; no first-slot fallback',()=>{
  const selection=selectionFromRecommendation(plan,item)!;
  assert.ok(matchesPlanOffering(selection,offering,slot));
  assert.equal(matchesPlanOffering(selection,offering,{...slot,id:id(6)}),false);
  assert.equal(matchesPlanOffering(selection,offering,{...slot,remaining:2}),false);
  assert.equal(matchesPlanOffering(selection,offering,{...slot,priceMinor:'300001'}),false);
  const free=selectionFromRecommendation(plan,{...item,totalMinor:'0',bookingMethod:'free_reservation'})!;
  assert.equal(matchesPlanOffering(free,{...offering,priceMinor:'0',customerReservationEnabled:true},{...slot,priceMinor:'0'}),true);
  assert.equal(directPlanBookingAllowed(free),true);
  assert.equal(matchesPlanOffering(free,{...offering,customerReservationEnabled:true},{...slot,priceMinor:'0'}),false);
  assert.throws(()=>planHoldInput(free,'Guest'));
  const event=selectionFromRecommendation(plan,{...item,category:'event',bookingMethod:'ticket'})!;
  assert.ok(matchesPlanOffering(event,{...offering,category:'event',event:{startsAt:item.startsAt,endsAt:slot.endsAt,maxGuests:10}}));
  assert.equal(matchesPlanOffering(event,{...offering,category:'event',event:{startsAt:'2035-01-01T19:00:00Z',endsAt:slot.endsAt,maxGuests:10}}),false);
  assert.equal(directPlanBookingAllowed(event),false);
  assert.throws(()=>planHoldInput(event,'Guest'));
});
