'use client';
import ConnectedRegistration from '@faji/business-web/connected/ConnectedRegistration';
export default function BusinessRegistration(){return <ConnectedRegistration onExit={()=>location.assign('/business')}/>;}
