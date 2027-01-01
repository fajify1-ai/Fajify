'use client';
import type {ReactNode} from 'react';
import {AuthForm} from '@faji/web-auth/form';
import {useBusinessLanguage} from './businessLanguage';

export function AuthPage({mode,optimized=false}:{optimized?:boolean;mode:'login'|'register'|'recover'|'reset'|'phone'|'phone-reset'}){
 const {tr}=useBusinessLanguage();
 return <AuthShell optimized={optimized} mode={mode} backHref={mode==='recover'||mode==='reset'||mode==='phone-reset'?'/login':'/'}><AuthForm mode={mode} audience="business" translate={tr}/></AuthShell>;
}
export function AuthShell({optimized=false,children,backHref='/',mode}:{optimized?:boolean;children:ReactNode;backHref?:string;mode?:string}){
 const {tr}=useBusinessLanguage();
 return <div className="auth-design auth-design-business business-v2-auth-shell" data-form={mode}><div className="auth-art"><img fetchPriority="high" src={optimized?'/reference/v2/bottles.webp':'/reference/v2/bottles.jpg'} alt={tr('A welcoming restaurant dining space')}/><div className="auth-art-copy"><h2>{tr('Your business, in good company.')}</h2><p className="auth-art-description">{tr('Manage your business workspace, reservations and operations with confidence.')}</p></div></div><section className="auth-body"><div className="v2-auth-header"><a href={backHref} className="v2-auth-back" aria-label={tr("Back")}>←</a><div className="v2-auth-brand"><img src="/reference/v2/logo-white.svg" alt="Fajify"/><span>Business</span></div></div><div className="v2-auth-glass">{children}</div></section></div>;
}
