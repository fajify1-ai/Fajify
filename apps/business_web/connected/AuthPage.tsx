'use client';
import type {ReactNode} from 'react';
import {AuthForm} from '@faji/web-auth/form';
import {languages,useBusinessLanguage} from './businessLanguage';

export function AuthPage({mode}:{mode:'login'|'register'|'recover'|'reset'|'phone'|'phone-reset'}){
 const {tr}=useBusinessLanguage();
 return <AuthShell><AuthForm mode={mode} audience="business" translate={tr}/></AuthShell>;
}
export function AuthShell({children,backHref='/'}:{children:ReactNode;backHref?:string}){
 const {code,choose,tr}=useBusinessLanguage();
 return <div className="auth-design auth-design-business business-v2-auth-shell"><div className="auth-art"><img src="/reference/v2/bottles.jpg" alt={tr('A welcoming restaurant dining space')}/><div className="auth-art-copy"><h2>{tr('Your business, in good company.')}</h2><p className="auth-art-description">{tr('Manage your business workspace, reservations and operations with confidence.')}</p></div></div><section className="auth-body"><div className="v2-auth-header"><a href={backHref} className="v2-auth-back" aria-label={tr("Back")}>←</a><div className="v2-auth-brand"><img src="/reference/v2/logo-white.svg" alt="Fajify"/><span>Business</span></div><label><span>{tr('Language')}</span><select value={code} onChange={e=>choose(e.target.value)}>{Object.entries(languages).map(([value,name])=><option key={value} value={value} lang={value}>{name}</option>)}</select></label></div><div className="v2-auth-glass">{children}</div></section></div>;
}
