"use client";
import dynamic from 'next/dynamic';
import { Component, type ReactNode } from 'react';
import LoadingFallback from './LoadingFallback';

import {useCustomerLanguage} from '../webapp/store/customerLanguage';

function AppFailure(){
 const {tr}=useCustomerLanguage();
 return <main className="connected"><section className="connection-state" role="alert"><h1>{tr('We couldn’t open Fajify')}</h1><p>{tr('Reload the page to try again.')}</p><button className="faji-primary" onClick={()=>window.location.reload()}>{tr('Reload Fajify')}</button></section></main>;
}

class CustomerAppBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){return this.state.failed?<AppFailure/>:this.props.children;}
}

const App=dynamic(()=>import('./CustomerApp'),{ssr:false,loading:()=><LoadingFallback/>});
export default function Client({initial='landing',rideEnabled=false}:{initial?:string;rideEnabled?:boolean}){return <CustomerAppBoundary><App initial={initial} rideEnabled={rideEnabled}/></CustomerAppBoundary>;}
