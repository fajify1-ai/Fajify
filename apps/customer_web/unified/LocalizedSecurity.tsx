'use client';
import {useEffect} from 'react';
import {SecuritySettings} from '@faji/web-auth/security';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';

export default function LocalizedSecurity({emailEnabled=false}:{emailEnabled?:boolean}){
 const {locale,tr}=useCustomerLanguage();
 useEffect(()=>{document.documentElement.lang=locale;},[locale]);
 return <SecuritySettings deliveryDeferred emailAvailable={emailEnabled} translate={tr} workspaceHref="/customer#profile"/>;
}
