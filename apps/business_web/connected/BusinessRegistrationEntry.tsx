'use client';
import ConnectedRegistration from './ConnectedRegistration';
export default function BusinessRegistrationEntry(){return <ConnectedRegistration loginHref="/login" dashboardHref="/dashboard" onExit={()=>location.assign('/')}/>;}
