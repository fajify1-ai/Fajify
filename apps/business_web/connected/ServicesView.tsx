'use client';
import type {CSSProperties} from 'react';
import {SignOut} from '@faji/web-auth/form';
type Destination='Reservations'|'Orders'|'Packages'|'QR';
type Service={id:string;name:string;tagline:string;color:string;destination?:Destination;action?:string;metrics:[string,string]};
const services:Service[]=[
 {id:'reservations',name:'Table & Seat Reservations',tagline:'Let customers book in advance',color:'#FA3F38',destination:'Reservations',action:'Manage reservations',metrics:['This month','Avg. value']},
 {id:'ordering',name:'In-Venue Ordering',tagline:'Table-side digital ordering',color:'#F59E0B',destination:'Orders',action:'Manage orders',metrics:['Orders/week','Via ordering']},
 {id:'tickets',name:'Event Tickets',tagline:'Sell tickets right on fajify',color:'#8B5CF6',destination:'Packages',action:'Configure events',metrics:['Sold/season','Last event']},
 {id:'delivery',name:'Delivery & Takeout',tagline:'Reach customers beyond your walls',color:'#22C55E',metrics:['Orders/week','Avg. value']},
 {id:'ride',name:'fajify Ride Integration',tagline:'Guests arrive, stress-free',color:'#3B82F6',metrics:['Rides/month','Ride revenue']},
 {id:'loyalty',name:'Loyalty & Rewards',tagline:'Keep them coming back',color:'#F97316',metrics:['Members','Points redeemed']},
 {id:'packages',name:'Curated Date Packages',tagline:'Offer unforgettable experiences',color:'#EC4899',destination:'Packages',action:'Configure packages',metrics:['Sold/month','Avg. value']},
 {id:'gifting',name:'Gifting & Add-ons',tagline:'The little extras that delight',color:'#14B8A6',metrics:['Add-ons/month','Add-on revenue']},
];
export default function ServicesView({businessName,onTab,signInHref}:{businessName:string;onTab:(tab:Destination)=>void;signInHref:"/login"|"/business/login"}){
 return <section className="services-page"><article className="services-summary"><div><p>FAJIFY BUSINESS SUITE</p><h2>8 business tools</h2><small>Explore services for {businessName}. Activation status is not available yet.</small></div><span aria-hidden="true">★</span></article>{services.map(service=><article key={service.id} className={'service-card'+(service.destination?' has-tool':'')} style={{'--service-color':service.color} as CSSProperties}><header><div><h2>{service.name}</h2><p>{service.tagline}</p></div><span className="service-status">{service.destination?'Manage':'Unavailable'}</span></header><div className="service-body">{service.destination?<><div className="service-metrics">{service.metrics.map(metric=><div key={metric}><small>{metric}</small><strong aria-label={metric+': unavailable'}>—</strong></div>)}</div><button onClick={()=>onTab(service.destination!)}>{service.action} →</button>{service.id==='tickets'&&<button onClick={()=>onTab('QR')}>Redeem server-issued ticket →</button>}</>:<p className="service-unavailable">Service activation is not available yet.</p>}</div></article>)}<div className="service-signout"><SignOut signInHref={signInHref}/></div></section>;
}
