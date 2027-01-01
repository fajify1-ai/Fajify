'use client';
import {SecuritySettings} from '@faji/web-auth/security';
import {useBusinessLanguage} from './businessLanguage';
export default function LocalizedSecurity({deliveryDeferred=false,workspace=false}:{deliveryDeferred?:boolean;workspace?:boolean}={}){
 const {tr}=useBusinessLanguage();
 return <SecuritySettings translate={tr} businessLayout workspace={workspace} deliveryDeferred={deliveryDeferred}/>;
}
