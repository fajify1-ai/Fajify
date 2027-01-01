'use client';

import {useState} from 'react';
import {useBusinessLanguage} from './businessLanguage';
import './business-v2.css';

const slides = [
  {image:'host.jpg',title:'Grow your business with Fajify',description:'Restaurants, lounges and event hosts across Lagos use Fajify to reach new guests.'},
  {image:'busy.jpg',title:'Fill your tables',description:'Take reservations and food pre-orders, and see who is coming before they arrive.'},
  {image:'stage.jpg',title:'Sell out your events',description:'Sell tickets, check guests in at the door and manage your payouts.'},
] as const;

export default function BusinessWelcome({unified=false}:{unified?:boolean}){
  const {tr}=useBusinessLanguage();
  const [slide,setSlide]=useState(0);
  const prefix=unified?'/business':'';
  const asset=(i:number)=>'/reference/v2/'+slides[i].image.replace('.jpg',unified?'.jpg':'.webp');
  function warmImage(src:string){
    const image=new Image();
    image.fetchPriority='low';
    image.src=src;
  }
  return <main className="business-v2-welcome">
    <link rel="preload" as="image" fetchPriority="high" href={asset(0)}/>
    <div className="v2-welcome-images" aria-hidden="true">
      {slides.map((item,i)=><div key={item.image} className={'v2-welcome-image'+(i===slide?' is-current':'')} style={{backgroundImage:i<=slide?'url('+asset(i)+')':undefined}}/>)}
    </div>
    <div className="v2-welcome-shade" aria-hidden="true"/>
    <header className="v2-onboard-logo"><img src="/reference/v2/logo-white.svg" alt="Fajify"/><span>Business</span></header>
    <section className="v2-welcome-body" aria-label={tr('Welcome')}>
      <div className="v2-welcome-copy" key={slide} aria-live="polite" aria-atomic="true"><h1>{tr(slides[slide].title)}</h1><p>{tr(slides[slide].description)}</p></div>
      <div className="v2-slide-dots">{slides.map((item,i)=><button key={item.image} aria-label={tr('Slide')+' '+(i+1)} aria-pressed={slide===i} type="button" onClick={()=>setSlide(i)}/>)}</div>
      {slide<slides.length-1?<button type="button" className="v2-welcome-primary" onPointerEnter={()=>warmImage(asset(slide+1))} onFocus={()=>warmImage(asset(slide+1))} onClick={()=>setSlide(v=>v+1)}>{tr('Next')}</button>:<a className="v2-welcome-primary" href={prefix+'/register'}>{tr('Create an account')}</a>}
      <a className="v2-welcome-login" onPointerEnter={()=>warmImage(unified?'/reference/v2/bottles.jpg':'/reference/v2/bottles.webp')} href={prefix+'/login'}>{tr('Log in')}</a>
    </section>
  </main>;
}
