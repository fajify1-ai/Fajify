'use client';
import type {ReactNode} from 'react';
import {AuthForm} from '@faji/web-auth/form';
import FajifyLogo from '../webapp/components/FajifyLogo';
import {languages,useBusinessLanguage} from './businessLanguage';

export function AuthPage({mode,verifyAvailable=false}:{mode:'login'|'register'|'recover'|'reset'|'verify'|'phone'|'phone-reset';verifyAvailable?:boolean}){
 const {tr}=useBusinessLanguage();
 return <AuthShell><AuthForm mode={mode} verifyAvailable={verifyAvailable} audience="business" translate={tr}/></AuthShell>;
}
export function AuthShell({children}:{children:ReactNode}){
 const {code,choose,tr}=useBusinessLanguage();
 return <div className="auth-design auth-design-business"><div className="auth-art"><img src="/reference/d2aaaff55cdcccab.jpg" alt={tr('A welcoming restaurant dining space')}/><div className="auth-art-copy"><h2>{tr('Your business, in good company.')}</h2><p className="auth-art-description">{tr('Manage your business workspace, reservations and operations with confidence.')}</p></div></div><section className="auth-body"><a href="/" aria-label={tr('Fajify homepage')}><FajifyLogo suffix="Business"/></a><label>{tr('Language')} <select value={code} onChange={e=>choose(e.target.value)}>{Object.entries(languages).map(([value,name])=><option key={value} value={value} lang={value}>{name}</option>)}</select></label>{children}</section></div>;
}
