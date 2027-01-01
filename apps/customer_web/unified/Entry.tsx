'use client';

import {useEffect,useState} from 'react';
import {usePages} from '@faji/web-ui/client';
import type {Schema} from '@faji/web-ui/types';
import {legacyDestination} from './legacy-navigation';
import LandingScreen from '../webapp/screens/LandingScreen';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
import {discoveryVenueCover} from '../webapp/venue-cover';

export default function Entry(){
 const {tr}=useCustomerLanguage();
 useEffect(()=>{
  const restore=()=>{const target=legacyDestination(window.location.hash);if(target)window.location.replace(target);};
  restore();
  window.addEventListener('hashchange',restore);
  return ()=>window.removeEventListener('hashchange',restore);
 },[]);
 const [query,setQuery]=useState('');
 const venues=usePages<Schema<'VenuePage'>>(query?'discovery/venues?'+new URLSearchParams({q:query}):'discovery/venues',false,3);
 const liveVenues=(venues.data?.items??[]).map(venue=>({
  id:venue.id,
  name:venue.name,
  category:venue.businessName,
  location:venue.city||venue.address||tr('Location not published'),
  rating:String(Number(venue.rating)),
  price:tr('View availability'),
  ...discoveryVenueCover(venue),
 }));

 return <LandingScreen
  live
  venues={liveVenues}
  onExplore={()=>window.location.assign('/customer#home')}
  discovery={{query,loading:venues.loading,error:!!venues.error,retry:venues.reload,clear:()=>setQuery('')}}
  onSearch={value=>{setQuery(value.trim().slice(0,120));document.getElementById('discover-results')?.focus();}}
  onGetStarted={()=>window.location.assign('/register')}
  onSignIn={()=>window.location.assign('/login')}
  onBusiness={()=>window.location.assign('https://business.fajify.com/')}
  onRide={()=>window.location.assign('/ride')}
  onVenue={id=>window.location.assign(`/customer#restaurant/${encodeURIComponent(id)}`)}
  onPlan={()=>window.location.assign('/customer#planForMe')}
 />;
}
