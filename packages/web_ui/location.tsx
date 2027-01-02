'use client';
import {useEffect,useRef,useState,type ComponentType} from 'react';
import {platform} from './client';

export type Coordinates={latitude:number;longitude:number};
export type MapPin=Coordinates&{id:string;name:string};
const mapKey=process.env.NEXT_PUBLIC_FAJI_GOOGLE_MAPS_KEY;
export const isCoordinate=(point:Coordinates|null|undefined):point is Coordinates=>!!point&&Number.isFinite(point.latitude)&&Math.abs(point.latitude)<=90&&Number.isFinite(point.longitude)&&Math.abs(point.longitude)<=180;
export const untranslatedLocationCopy = (copy:string)=>copy;
export type MapProps={variant?:'registration'|'event';deferInSettings?:boolean;translate?:(copy:string)=>string;pins:MapPin[];fallbackText?:string;center?:Coordinates|null;focus?:Coordinates|null;onPick?:(point:Coordinates)=>void;onSelect?:(id:string)=>void};

export function LocationMap(props:MapProps){
 const tr=props.translate??untranslatedLocationCopy;
 const [Renderer,setRenderer]=useState<ComponentType<MapProps&{apiKey:string}>|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState('');
 const [browserKey,setBrowserKey]=useState(mapKey);
 const pin=props.center??props.pins[0];
 if(Renderer&&browserKey)return <div className={'location-map-controls is-map-open'+(props.variant==='registration'?' reg-map-live':'')}><Renderer apiKey={browserKey} {...props}/></div>;
 async function open(){
  setLoading(true);setError('');
  try{
   const permit=await platform<{allowed:boolean;browserKey?:string}>('mapping/web-load',{});
   if(permit?.allowed!==true)throw Error('Interactive map permission could not be verified.');
   const key=permit.browserKey||mapKey;
   if(!key)throw Error('Interactive maps are unavailable.');
   setBrowserKey(key);
   const {default:provider}=await import('./location-google');
   setRenderer(()=>provider);
  }catch(error){setError(error instanceof Error?error.message:'Interactive map unavailable.');}
  finally{setLoading(false);}
 }
 if(props.variant==='registration')return <div className="reg-location-map-controls">
  <button type="button" className="reg-map reg-map-launch" aria-label={tr('Open interactive map')} disabled={loading} onClick={()=>void open()}>
   <i aria-hidden="true"/><i aria-hidden="true"/><span className="reg-pin" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30"><path d="M12 22s7-7 7-13a7 7 0 0 0-14 0c0 6 7 13 7 13Zm0-16a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/></svg></span>
   <span className="reg-map-label">{tr(loading?'Checking map availability…':'Open interactive map')}</span>
  </button>
  {error&&(props.deferInSettings?<p className="reg-location-notice" role="status">{tr('The interactive map is unavailable, Try again or set it up later in your business settings')}</p>:<p className="location-map-error" role="status">{tr(error)} {props.fallbackText&&tr(props.fallbackText)}</p>)}
 </div>;
 return <div className="location-map-controls">
  <button type="button" className="faji-outline" disabled={loading} onClick={()=>void open()}>{tr(loading?'Checking map availability…':'Open interactive map')}</button>
  {!props.onPick&&isCoordinate(pin)&&<a className="pin-link" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(pin.latitude+','+pin.longitude)} target="_blank" rel="noopener noreferrer">{tr("View pin in Google Maps ↗")}</a>}
  {error&&<p className="location-map-error" role="status">
   {tr(error)}{props.fallbackText&&' '+props.fallbackText}
  </p>}
 </div>;
}

export type BusinessPlace=Coordinates&{address:string;city:string;area:string};
type Lookup=(input:{query:string}|Coordinates)=>Promise<BusinessPlace[]>;
const validPlace=(place:BusinessPlace)=>isCoordinate(place)&&Boolean(place.address?.trim()&&place.city?.trim()&&place.area?.trim());

export function LocationPicker({value,address,onConfirm,lookup,onPending,variant,onAddressChange,onUnresolvedPoint,deferInSettings=false,translate:tr=untranslatedLocationCopy}:{variant?:'registration'|'event';deferInSettings?:boolean;onAddressChange?:(address:string)=>void;onUnresolvedPoint?:(point:Coordinates)=>void;translate?:(copy:string)=>string;value:Coordinates|null;address?:string;onConfirm:(place:BusinessPlace)=>void;lookup:Lookup;onPending?:(pending:boolean)=>void}){
 const [query,setQuery]=useState('');
 const [suggestions,setSuggestions]=useState<BusinessPlace[]>([]);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [focus,setFocus]=useState<Coordinates|null>(null);
 const [picked,setPicked]=useState<Coordinates|null>(null);
 const [resolved,setResolved]=useState<BusinessPlace|null>(null);
 const request=useRef(0);
 const previousAddress=useRef(address);
 useEffect(()=>()=>{request.current++;},[]);
 useEffect(()=>{
  if(variant!=='registration'||previousAddress.current===address)return;
  previousAddress.current=address;request.current++;setBusy(false);setPicked(null);setResolved(null);setFocus(null);setSuggestions([]);setMessage('');onPending?.(false);
 },[address,variant,onPending]);

 function select(place:BusinessPlace){
  if(!validPlace(place))return;
  setSuggestions([]);setPicked(place);setResolved(place);setFocus(place);
  onPending?.(true);setMessage('');
 }
 async function resolve(point:Coordinates,generation:number,approximate=false){
  if(!isCoordinate(point)||generation!==request.current)return;
  setBusy(true);setPicked(point);setResolved(null);setSuggestions([]);setMessage('Finding the address for this pin…');
  onPending?.(true);
  try{
   const matches=await lookup(point);
   if(generation!==request.current)return;
   const found=matches.find(validPlace);
   if(!found){if(onUnresolvedPoint){onUnresolvedPoint(point);setPicked(null);onPending?.(false);setMessage(deferInSettings?'Address lookup is unavailable. Try again or set it up later in your business settings':'Location captured. Confirm the address details manually.');}else setMessage('No complete address found at this pin. Move it or search for a nearby landmark.');return;}
   setResolved({...found,...point});
   setMessage(approximate?'Your device location is approximate. Check the address and adjust the pin if needed.':'');
  }catch{
   if(generation===request.current){if(onUnresolvedPoint){onUnresolvedPoint(point);setPicked(null);onPending?.(false);setMessage(deferInSettings?'Address lookup is unavailable. Try again or set it up later in your business settings':'Location captured. Confirm the address details manually.');}else setMessage(deferInSettings?'Address lookup is unavailable. Try again or set it up later in your business settings':'Address lookup is unavailable. Try again or search for the business.');}
  }finally{if(generation===request.current)setBusy(false);}
 }
 async function search(){
  const generation=++request.current;
  setBusy(true);setMessage('');setSuggestions([]);
  try{
   const matches=await lookup({query:(variant==='registration'&&onAddressChange?address??'':query).trim()});
   if(generation!==request.current)return;
   const results=matches.filter(validPlace);
   setSuggestions(results);
   if(!results.length)setMessage('No matching address found. Try the business name, street, or a nearby landmark.');
  }catch{
   if(generation===request.current)setMessage(deferInSettings?'Address lookup is unavailable. Try again or set it up later in your business settings':'Location search is unavailable. Try again.');
  }finally{if(generation===request.current)setBusy(false);}
 }
 function locate(){
  const generation=++request.current;
  const unavailable=()=>{
   if(generation!==request.current)return;
   setBusy(false);if((variant==='registration'||variant==='event')&&!picked)onPending?.(false);setMessage('Location access was denied or unavailable. Search for your business or choose a point on the map.');
  };
  if(!navigator.geolocation){unavailable();return;}
  setBusy(true);if(variant==='registration'||variant==='event')onPending?.(true);setMessage('Requesting device location…');
  navigator.geolocation.getCurrentPosition(({coords})=>{
   if(generation!==request.current)return;
   const point={latitude:coords.latitude,longitude:coords.longitude};
   setFocus(point);void resolve(point,generation,coords.accuracy>100);
  },unavailable,{enableHighAccuracy:true,timeout:10000,maximumAge:0});
 }

 const pin=picked??value;
 const results=suggestions.length>0&&<ul aria-label={tr("Address results")}>{suggestions.map(item=><li key={item.address+item.latitude+item.longitude}>
    <button type="button" className="faji-outline" onClick={()=>select(item)}>{item.address}</button>
   </li>)}</ul>;
 const map=<LocationMap variant={variant} deferInSettings={deferInSettings} translate={tr} pins={pin?[{...pin,id:'premises',name:tr('Business entrance')}]:[]} center={pin} focus={focus} onPick={point=>void resolve(point,++request.current)} fallbackText={tr("Search for a business or use your current location.")}/>;
 const searchControls=<div className="address-lookup">
   <label>{tr("Find my business")}<input type="search" placeholder={tr("Business name, address or landmark")} disabled={busy} value={query} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();if(!busy&&query.trim().length>=3)void search();}}} onChange={event=>{setQuery(event.target.value);setSuggestions([]);setMessage('');}} maxLength={160}/></label>
   <button type="button" className="faji-outline" disabled={busy||query.trim().length<3} onClick={()=>void search()}>{tr("Search")}</button>
   {results}
  </div>;
 const feedback=<>
  {(resolved||(!picked&&value&&address&&variant!=='registration'))&&<div className="premises-address">
   <strong>{tr(resolved?'Selected address':'Confirmed address')}</strong>
   <p>{resolved?.address??address}</p>
  </div>}
  {message&&<p className={deferInSettings&&message.includes('unavailable')?'reg-location-notice':undefined} role="status">{tr(message)}</p>}
  {picked&&!resolved&&!busy&&<button type="button" className="faji-outline" onClick={()=>void resolve(picked,++request.current)}>{tr("Retry address lookup")}</button>}
  {picked&&(value||variant==='registration'||variant==='event')&&<button type="button" className="faji-outline" onClick={()=>{
   request.current++;setBusy(false);setPicked(null);setResolved(null);
   setSuggestions([]);setFocus(value);setMessage('');onPending?.(false);
  }}>{tr(value?"Keep confirmed location":"Use entered address")}</button>}
  {resolved&&<button type="button" className="faji-primary" disabled={busy} onClick={()=>{
   onConfirm(resolved);setPicked(null);setResolved(null);onPending?.(false);
   setMessage('Business location confirmed.');
  }}>{tr("Confirm business location")}</button>}
 </>;
 if(variant==='registration')return <section className="reg-location-picker" aria-label={tr("Select business location")}>
  {onAddressChange?<><div className="reg-field"><label htmlFor="registration-business-address">{tr('Address')}</label><div className="reg-address-input">
   <input id="registration-business-address" value={address??''} onChange={event=>onAddressChange(event.target.value)} maxLength={1000} autoComplete="street-address" onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();if(!busy&&(address??'').trim().length>=3&&(address??'').trim().length<=160)void search();}}}/>
   <button type="button" aria-label={tr('Search address')} title={tr('Search address')} disabled={busy||(address??'').trim().length<3||(address??'').trim().length>160} onClick={()=>void search()}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg></button>
  </div></div>{results&&<div className="reg-location-search">{results}</div>}</>:<details className="reg-location-search"><summary>{tr("Find an address")}</summary>{searchControls}</details>}
  {map}
  <button type="button" className="reg-action reg-secondary reg-device-location" disabled={busy} onClick={locate}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M12 22s7-7 7-13a7 7 0 0 0-14 0c0 6 7 13 7 13Zm0-16a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"/></svg>{tr("I'm at my business, use my location")}</button>
  {feedback}
 </section>;
 return <section className="premises-picker premises-card" aria-label={tr("Select business location")}>
  <div className="premises-intro">
   <h3>{tr("Are you at your business location?")}</h3>
   <p>{tr("Use your device location if you’re there. Otherwise, search for the venue or place a pin on the map.")}</p>
  </div>
  <div className="pin-tools">
   <button type="button" className="faji-primary" disabled={busy} onClick={locate}>{tr("Use my current location")}</button>
   {map}
  </div>
  {searchControls}
  {feedback}
 </section>;
}
