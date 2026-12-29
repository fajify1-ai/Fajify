import type { ReactNode } from 'react';
import {BusinessDocumentLanguage} from '../connected/businessLanguage';
import '../webapp/styles.css';
import '../connected/styles.css';
import '../connected/business-v2.css';
export const metadata = {
 title: 'Fajify Business',
 icons:{icon:'/icon.svg',shortcut:'/icon.svg',apple:'/icon.svg'}
};
export default function Layout({children}:{children:ReactNode}) { return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:`(function(){
 const root=document.documentElement;
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
 if(true){
  const selected=read('fajify:merchant-theme');
  const signedOutAuth=['login','register','recover','reset-password','phone-login','phone-recovery'].includes(location.pathname.split('/').pop());
  root.dataset.merchant=selected==='light'||(selected!=='dark'&&signedOutAuth)?'light':'dark';
  const code=read('fajify.business.language');
  const region={en:'en-NG',pcm:'pcm-NG',yo:'yo-NG',ig:'ig-NG',ha:'ha-NG'};
  if(Object.prototype.hasOwnProperty.call(region,code))root.lang=region[code];
 }else if(location.pathname.startsWith('/customer')||location.pathname.startsWith('/dashboard')){
  const mode=read('fajify:customer-theme');
  root.dataset.dark=String(mode==='dark'||(mode!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches));
 }
})()`}}/></head><body><BusinessDocumentLanguage/>{children}</body></html> }
