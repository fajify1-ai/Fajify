import type { ReactNode } from 'react';
import { AuthForm } from '@faji/web-auth/form';
import FajifyLogo from '../webapp/components/FajifyLogo';
export function AuthPage({mode}:{mode:'login'|'register'|'recover'|'reset'|'phone'|'phone-reset'}) { return <AuthShell><AuthForm mode={mode} audience="business"/></AuthShell> }
export function AuthShell({children}:{children:ReactNode}) { return <div className="auth-design auth-design-business"><div className="auth-art"><img src="/reference/d2aaaff55cdcccab.jpg" alt="A welcoming restaurant dining space"/><div className="auth-art-copy"><p className="auth-art-eyebrow">FAJIFY BUSINESS</p><h2>Your business, in good company.</h2><p className="auth-art-description">Manage your business workspace, reservations and operations with confidence.</p></div></div><section className="auth-body"><a href="/" aria-label="Fajify homepage"><FajifyLogo suffix="Business" /></a>{children}</section></div> }
