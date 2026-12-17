'use client';
import {useState,type ComponentType} from 'react';
import {platform} from './client';

export type Coordinates={latitude:number;longitude:number};
export type MapPin=Coordinates&{id:string;name:string};
const mapKey=process.env.NEXT_PUBLIC_FAJI_GOOGLE_MAPS_KEY;
export const isCoordinate=(point:Coordinates|null|undefined):point is Coordinates=>!!point&&Number.isFinite(point.latitude)&&Math.abs(point.latitude)<=90&&Number.isFinite(point.longitude)&&Math.abs(point.longitude)<=180;
export type MapProps={pins:MapPin[];fallbackText?:string;center?:Coordinates|null;focus?:Coordinates|null;onPick?:(point:Coordinates)=>void;onSelect?:(id:string)=>void};

export function LocationMap(props:MapProps){
 const [Renderer,setRenderer]=useState<ComponentType<MapProps&{apiKey:string}>|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState('');
 const [browserKey,setBrowserKey]=useState(mapKey);
 const pin=props.center??props.pins[0];
 if(Renderer&&browserKey)return <div className="location-map-controls is-map-open"><Renderer apiKey={browserKey} {...props}/></div>;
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
 return <div className="location-map-controls">
  <button type="button" className="faji-outline" disabled={loading} onClick={()=>void open()}>{loading?'Checking map availability…':'Open interactive map'}</button>
  {!props.onPick&&isCoordinate(pin)&&<a className="pin-link" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(pin.latitude+','+pin.longitude)} target="_blank" rel="noopener noreferrer">View pin in Google Maps ↗</a>}
  {error&&<p className="location-map-error" role="status">
   {error}{props.fallbackText&&' '+props.fallbackText}
  </p>}
 </div>;
}
export function LocationPicker({value,onChange,lookup,onPending,address,onAddress}:{address?:string;onAddress?:(address:string)=>void;onPending?:(pending:boolean)=>void;value:Coordinates|null;onChange:(value:Coordinates)=>void;lookup:(input:{query?:string}&Partial<Coordinates>)=>Promise<(Coordinates&{address:string})[]>}){
 const [typed,setQuery]=useState<string|null>(null);
 const query=typed??address??'';
 const [manual,setManual]=useState({latitude:'',longitude:''});
 const [suggestions,setSuggestions]=useState<(Coordinates&{address:string})[]>([]);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [focus,setFocus]=useState<Coordinates|null>(null);
 const [pending,setPending]=useState<(Coordinates&{address?:string})|null>(null);
 function pick(point:Coordinates&{address?:string}){
  if(!isCoordinate(point))return;
  setPending(point);
  onPending?.(true);
  setMessage('Confirm the pin if it marks your business entrance.');
 }
 async function search(reverse=false){
  setBusy(true);setMessage('');setSuggestions([]);
  try{
   const point=pending??value;
   const points=await lookup(reverse&&point?{latitude:point.latitude,longitude:point.longitude}:{query:query.trim()});
   setSuggestions(points);
   if(!points.length)setMessage('No matching address found. You can use GPS or enter coordinates.');
  }catch(error){setMessage(error instanceof Error?error.message:'Location search failed. Try again.');}finally{setBusy(false);}
 }
 function locate(){
  if(!navigator.geolocation){setMessage('Location access is unavailable. Enter coordinates or select a point on the map.');return;}
  setBusy(true);setMessage('Requesting device location…');
  navigator.geolocation.getCurrentPosition(({coords})=>{
   const point={latitude:coords.latitude,longitude:coords.longitude};
   pick(point);setFocus(point);setBusy(false);
  },()=>{setMessage('Location access was denied or unavailable. Enter coordinates or select a point on the map.');setBusy(false);},{enableHighAccuracy:true,timeout:10000,maximumAge:0});
 }
 const pin=pending??value;
 return <section className="premises-picker" aria-label="Select business location" style={{display:'grid',gap:12}}>
  <div className="address-lookup">
   <label>Search address<input type="search" placeholder="Street, area and city" disabled={busy} value={query} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();if(query.trim().length>=3)void search();}}} onChange={event=>{setQuery(event.target.value);setSuggestions([]);setMessage("");}} maxLength={160}/></label>
   <button type="button" className="faji-outline" disabled={busy||query.trim().length<3} onClick={()=>void search()}>Search</button>
   {query.trim()&&<a className="pin-link" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query.trim())} target="_blank" rel="noopener noreferrer">Search in Google Maps ↗</a>}
   {pin&&<button type="button" className="faji-outline" disabled={busy} onClick={()=>void search(true)}>Look up pin address</button>}
   {suggestions.length>0&&<ul aria-label="Address results">{suggestions.map((item,index)=><li key={index}>
    <button type="button" className="faji-outline" onClick={()=>{setFocus(item);pick(item);setQuery(item.address);setSuggestions([]);}}>{item.address}</button>
   </li>)}</ul>}
  </div>
  <div className="pin-tools">
  <button type="button" className="faji-outline" disabled={busy} onClick={locate}>Use my location</button>
  <LocationMap pins={pin?[{...pin,id:'premises',name:'Business premises'}]:[]} center={pin} focus={focus} onPick={pick} fallbackText="Use device location or enter coordinates to place the pin."/>
  </div>
  <details>
   <summary>Enter coordinates</summary>
   <div className="pin-coordinates">
   <label>Latitude<input placeholder="6.5244" value={manual.latitude} inputMode="decimal" onChange={event=>setManual({...manual,latitude:event.target.value})}/></label>
   <label>Longitude<input placeholder="3.3792" value={manual.longitude} inputMode="decimal" onChange={event=>setManual({...manual,longitude:event.target.value})}/></label>
   </div>
   <button type="button" className="faji-outline" onClick={()=>{
    const point={latitude:Number(manual.latitude),longitude:Number(manual.longitude)};
    if(!manual.latitude.trim()||!manual.longitude.trim()||!isCoordinate(point)){
     setMessage('Enter a latitude from −90 to 90 and a longitude from −180 to 180.');return;
    }
    pick(point);setFocus(point);
   }}>Use coordinates</button>
  </details>
  {pin&&<a className="pin-link" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(pin.latitude+','+pin.longitude)} target="_blank" rel="noopener noreferrer">View pin in Google Maps ↗</a>}
  {message&&<p role="status">{message}</p>}
  {pin&&<p>{pending?'Selected':'Confirmed'}: {pin.latitude.toFixed(6)}, {pin.longitude.toFixed(6)}</p>}
  {pending&&<button type="button" className="faji-primary" onClick={()=>{
   const {latitude,longitude,address}=pending;
   onChange({latitude,longitude});
   if(address)onAddress?.(address);
   setPending(null);
   onPending?.(false);
   setMessage('Business location confirmed.');
  }}>Confirm location</button>}
 </section>;
}
