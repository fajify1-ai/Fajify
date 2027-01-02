'use client';
import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {useBusinessLanguage} from './businessLanguage';
import {soldPercent,type FeaturedTicketSales} from './featuredTicketSales';

function CategoryTicker({text}:{text:string}){
 const {tr}=useBusinessLanguage();
 const viewport=useRef<HTMLDivElement>(null),line=useRef<HTMLSpanElement>(null);
 const [size,setSize]=useState(0);
 useEffect(()=>{
  const container=viewport.current,item=line.current;
  if(!container||!item)return;
  const measure=()=>{const width=item.getBoundingClientRect().width;setSize(width>container.clientWidth+1?width:0)};
  measure();
  const resize=new ResizeObserver(measure);
  resize.observe(container);resize.observe(item);
  return ()=>resize.disconnect();
 },[text]);
 return <div ref={viewport} className="v2-ticket-category-viewport" role="group" aria-label={tr('Ticket categories')} data-overflow={size>0} tabIndex={size>0?0:undefined} title={text}>
  <div className="v2-ticket-category-track" style={{'--ticket-scroll-duration':Math.max(8,(size+24)/24)+'s'} as CSSProperties}>
   <span ref={line}>{text}</span>{size>0&&<span className="v2-ticket-category-copy" aria-hidden="true">{text}</span>}
  </div>
 </div>;
}

export function TicketSalesProgress({sales}:{sales:FeaturedTicketSales}){
 const {tr,locale}=useBusinessLanguage();
 const total=`${sales.issued.toLocaleString(locale)} / ${sales.capacity.toLocaleString(locale)} ${tr('sold')}`;
 const percent=soldPercent(sales);
 const categories=sales.categories.map(row=>row.issued.toLocaleString(locale)+' '+row.name).join(' · ');
 return <>
  <div className="v2-featured-capacity">
   {categories?<CategoryTicker text={categories}/>:<span>{tr('Tickets sold')}</span>}
   <strong>{total}</strong>
  </div>
  <div className="overview-capacity" role="progressbar" aria-label={tr('Tickets sold')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={total}><span style={{width:percent+'%'}}/></div>
 </>;
}

export function FeaturedScanButton({name,disabled,onScan}:{name?:string;disabled:boolean;onScan?:()=>void}){
 const {tr}=useBusinessLanguage();
 return <button type="button" className="faji-primary v2-featured-scan" disabled={disabled||!onScan} onClick={onScan}>
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4m0 6v4a1 1 0 0 1-1 1h-4m-6 0H5a1 1 0 0 1-1-1v-4M8 12h8"/></svg>
  <span>{name?tr('Scan for {name}',{name}):tr('Scan Tickets')}</span>
 </button>;
}
