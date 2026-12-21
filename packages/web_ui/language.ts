'use client';
import {useSyncExternalStore} from 'react';

export type MessageValues=Record<string,string|number>;
export type WebLanguage='en'|'pcm'|'yo'|'ig'|'ha'|'fr';
export const displayLocale:Record<WebLanguage,string>={
 en:'en-NG',pcm:'pcm-NG',yo:'yo-NG',ig:'ig-NG',ha:'ha-NG',fr:'fr-FR',
};
export const languagePreferences={
 customer:{key:'fajify.customer.language',changed:'fajify:customer-language'},
 business:{key:'fajify.business.language',changed:'fajify:business-language'},
} as const;

export function fillMessage(message:string, values?:MessageValues) {
 return values ? message.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g,(match,key:string)=>
  Object.prototype.hasOwnProperty.call(values,key)?String(values[key]):match) : message;
}

export function createLanguagePreference<T extends WebLanguage>(languages:readonly T[], settings:{key:string;changed:string}){
 const fallback='en' as T;
 let session:T|undefined;
 function valid(value:unknown):value is T {return typeof value==='string'&&(languages as readonly string[]).includes(value);}
 function current():T {
  if(session)return session;
  if(typeof window==='undefined')return fallback;
  try{const code=window.localStorage.getItem(settings.key);return valid(code)?code:fallback;}catch{return fallback;}
 }
 function choose(value:string) {
  if(!valid(value)||typeof window==='undefined')return;
  try{window.localStorage.setItem(settings.key,value);session=undefined;}catch{session=value;}
  window.dispatchEvent(new Event(settings.changed));
 }
 function subscribe(notify:()=>void) {
  const changed=(event:StorageEvent)=>{if(event.key===null||event.key===settings.key){session=undefined;notify();}};
  window.addEventListener(settings.changed,notify);
  window.addEventListener('storage',changed);
  return ()=>{window.removeEventListener(settings.changed,notify);window.removeEventListener('storage',changed);};
 }
 function useCode(){return useSyncExternalStore(subscribe,current,()=>fallback);}
 return {current,choose,subscribe,useCode};
}
