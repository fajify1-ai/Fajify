import type { ReactNode } from 'react';
import { AuthForm } from '@faji/web-auth/form';
import FajifyLogo from '../webapp/components/FajifyLogo';
export function AuthPage({mode}:{mode:'login'|'register'|'recover'|'reset'|'phone'|'phone-reset'}) { return <AuthShell><AuthForm mode={mode} audience="customer"/></AuthShell> }
export function AuthShell({children}:{children:ReactNode}) { return <div className="auth-design"><div className="auth-art"><img src="/reference/2b62efd44783a784.jpg" alt="Illustrative Fajify dining experience"/><p>We simplify the planning. You enjoy the moments.</p></div><section className="auth-body"><a href="/" aria-label="Fajify homepage"><FajifyLogo  /></a>{children}</section></div> }
