'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import {useBusinessLanguage} from '@faji/business-web/connected/businessLanguage';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';

export default function DocumentLanguage(){
 const path=usePathname()||'/';
 const business=useBusinessLanguage();
 const customer=useCustomerLanguage();
 useEffect(()=>{
  const merchant=path==='/business'||path.startsWith('/business/');
  const accountSecurity=path==='/account-security'||path.endsWith('/account-security');
  if(!accountSecurity)document.documentElement.lang=merchant?business.locale:customer.locale;
 },[path,business.locale,customer.locale]);
 return null;
}
