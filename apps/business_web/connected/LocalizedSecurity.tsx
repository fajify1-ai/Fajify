'use client';
import {SecuritySettings} from '@faji/web-auth/security';
import {useBusinessLanguage} from './businessLanguage';
export default function LocalizedSecurity(){
 const {tr}=useBusinessLanguage();
 return <SecuritySettings translate={tr} businessLayout/>;
}
