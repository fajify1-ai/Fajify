'use client';
import { useBusinessLanguage } from './businessLanguage';
import type {ReactNode} from 'react';
type Variant='rows'|'grid'|'form'|'metric'|'dashboard'|'page';
export function BusinessLoading({variant='rows',label='Loading content…'}:{variant?:Variant;label?:string}){
  const { tr } = useBusinessLanguage();
 const heights:Record<Variant,number[]>={rows:[64,64,64],grid:[120,120,120],form:[72,100,72],metric:[32],dashboard:[180,88,112,96,132,100,150,120],page:[56,160,120,120]};
 return <div className={`business-loading business-loading--${variant}`} role="status" aria-busy="true"><span className="sr-only">{tr(label)}</span>{heights[variant].map((height,index)=><div key={index} className="business-loading-card" style={{minHeight:height}} aria-hidden="true"><span/><span/><span/></div>)}</div>;
}
export function BusinessState({loading,variant='rows',label,error,empty,retry,signInHref,children}:{loading?:boolean;variant?:Variant;label?:string;error?:string;empty?:boolean;retry?:()=>void;signInHref?:string;children?:ReactNode}){
  const { tr } = useBusinessLanguage();
 if(loading)return <BusinessLoading variant={variant} label={label}/>;
 if(error)return <div className="business-resource-state"><div className="connection-state" role="alert"><p>{tr(error)}</p>{retry&&<button className="faji-outline" onClick={retry}>{tr('Try again')}</button>}{signInHref&&<a href={signInHref}>{tr('Sign in')}</a>}</div></div>;
 if(empty)return <div className="business-resource-state"><div className="connection-state"><p>{tr('Nothing here yet.')}</p><p>{tr('Available items will appear here when published.')}</p></div></div>;
 return <>{children}</>;
}
export function BusinessPageLoading(){return <main className="business-loading-page"><BusinessLoading variant="page" label="Loading Fajify Business…"/></main>;}
