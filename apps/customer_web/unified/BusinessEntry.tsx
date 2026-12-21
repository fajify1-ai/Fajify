"use client";
import BusinessEntry from '@faji/business-web/webapp/components/BusinessEntry';
import {useBusinessLanguage} from "@faji/business-web/connected/businessLanguage";
export default function Entry(){const {tr}=useBusinessLanguage();return <BusinessEntry translate={tr} preview={false} onBack={()=>location.assign('/')} onSignIn={()=>location.assign('/business/login')} onRegister={()=>location.assign('/business/register')} onExplore={()=>location.assign('/business/dashboard')}/>;}
