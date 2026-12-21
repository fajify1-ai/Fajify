'use client';
import {useCallback} from 'react';
import {createLanguagePreference,displayLocale,fillMessage,languagePreferences,type MessageValues} from '@faji/web-ui/language';
import discovery from '../locales/discoveryTranslations';
import transaction from '../locales/transactionTranslations';
import account from '../locales/accountTranslations';
import shell from '../locales/shellTranslations';

export const customerLanguages={en:'English',pcm:'Nigerian Pidgin',yo:'Yorùbá',ig:'Igbo',ha:'Hausa',fr:'Français'};
export type CustomerLanguage=keyof typeof customerLanguages;
const index={pcm:0,yo:1,ig:2,ha:3,fr:4};
const preference=createLanguagePreference(Object.keys(customerLanguages) as CustomerLanguage[],languagePreferences.customer);
const dictionary=Object.assign(Object.create(null) as Record<string,readonly string[]>,shell,account,transaction,discovery);
export function useCustomerLanguage(){
 const code=preference.useCode();
 const tr=useCallback((english:string,values?:MessageValues)=>
  fillMessage(code==='en'?english:dictionary[english]?.[index[code]]??english,values),[code]);
 return {code,locale:displayLocale[code],choose:preference.choose,tr};
}
