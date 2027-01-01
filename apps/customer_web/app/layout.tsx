import type { ReactNode } from 'react';
import DocumentLanguage from '../unified/DocumentLanguage';
import '../webapp/styles.css';
import '../connected/styles.css';
import '../connected/customer-polish.css';
import '../unified/auth.css';
import './waitlist/waitlist.css';
import './businesswaitlist/businesswaitlist.css';
export const metadata = {
 title: 'Fajify',
 icons:{icon:'/icon.svg',shortcut:'/icon.svg',apple:'/icon.svg'}
};
export default function Layout({children}:{children:ReactNode}) { return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:`(function(){
 const root=document.documentElement;
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
 const region={en:'en-NG',pcm:'pcm-NG',yo:'yo-NG',ig:'ig-NG',ha:'ha-NG',fr:'fr-FR'};
 const code=read('fajify.customer.language');
 if(Object.prototype.hasOwnProperty.call(region,code)){
  root.lang=region[code];
 }
 if(['/login','/register','/recover','/reset-password','/phone-login','/phone-recovery'].includes(location.pathname)||location.pathname.startsWith('/customer')||location.pathname.startsWith('/dashboard')||location.pathname.startsWith('/receipts')||location.pathname==='/account-security'){
  const mode=read('fajify:customer-theme');
  root.dataset.dark=String(mode==='dark');
 }
})()`}}/></head><body><DocumentLanguage/>{children}</body></html> }
