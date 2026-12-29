'use client';
import {useEffect} from 'react';
import {SecuritySettings} from '@faji/web-auth/security';
import {useBusinessLanguage} from '@faji/business-web/connected/businessLanguage';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';

export default function LocalizedSecurity({business,emailEnabled=false}:{business:boolean;emailEnabled?:boolean}){
 const merchant=useBusinessLanguage(),customer=useCustomerLanguage();
 const {locale,tr}=business?merchant:customer;
 useEffect(()=>{document.documentElement.lang=locale;},[locale]);
 return <SecuritySettings deliveryDeferred emailAvailable={emailEnabled} translate={tr} workspaceHref={business?'/business/dashboard':'/customer#profile'}/>;
}
