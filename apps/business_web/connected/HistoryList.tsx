'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {platform} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';
import {BusinessState} from './BusinessLoading';
import type {Page} from './branchHistory';

function More({load}:{load:()=>void}){
 const edge=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const node=edge.current;
  if(!node)return;
  if(!('IntersectionObserver' in window)){load();return;}
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();load();}
  },{rootMargin:'600px'});
  observer.observe(node);
  return ()=>observer.disconnect();
 },[load]);
 return <div ref={edge} aria-hidden="true"/>;
}

// Keep the full calendar index for exact counts. Mount cards as they approach
// the viewport, without changing the controls or requiring a pagination click.
export function HistoryList<T>({rows,render}:{rows:T[];render:(item:T)=>ReactNode}){
 const [limit,setLimit]=useState(50);
 return <>{rows.slice(0,limit).map(render)}{rows.length>limit&&<More load={()=>setLimit(n=>n+50)}/>}</>;
}

// Keyed by identity, branch, filter and closed count at the caller.
// Closed orders never need to be downloaded just to operate the active queue.
export function ClosedOrders({path,render,empty}:{path:string;render:(item:MerchantRow)=>ReactNode;empty:ReactNode}){
 const [result,setResult]=useState<Page<MerchantRow>>();
 const [cursor,setCursor]=useState('');
 const [error,setError]=useState('');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  const signal=controller.signal;
  const url=path+(cursor?'&before='+encodeURIComponent(cursor):'');
  void platform<Page<MerchantRow>>(url,undefined,'GET',signal).then(page=>{
   if(signal.aborted)return;
   setResult(previous=>({items:[...(previous?.items??[]),...page.items],nextCursor:page.nextCursor}));
  }).catch(e=>{
   if(!signal.aborted)setError(e instanceof Error?e.message:'Unable to load.');
  });
  return ()=>controller.abort();
 },[cursor,path,retry]);
 if(error)return <BusinessState error={error} retry={()=>{setError('');setRetry(n=>n+1)}}/>;
 if(!result)return <BusinessState loading/>;
 const next=result.nextCursor;
 return <>{result.items.length?result.items.map(render):empty}
  {next&&next!==cursor&&<More load={()=>setCursor(next)}/>}</>;
}
