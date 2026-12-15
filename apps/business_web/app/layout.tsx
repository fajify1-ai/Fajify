import type { ReactNode } from 'react';
import '../webapp/styles.css';
import '../connected/styles.css';
export const metadata = {
 title: 'Fajify Business',
 icons:{icon:'/icon.svg',shortcut:'/icon.svg',apple:'/icon.svg'}
};
export default function Layout({children}:{children:ReactNode}) { return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{__html:`(function(){
 const root=document.documentElement;
 const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
 if(true){
  root.dataset.merchant=read('fajify:merchant-theme')==='light'?'light':'dark';
 }else if(location.pathname.startsWith('/customer')||location.pathname.startsWith('/dashboard')){
  const mode=read('fajify:customer-theme');
  root.dataset.dark=String(mode==='dark'||(mode!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches));
 }
})()`}}/></head><body>{children}</body></html> }
