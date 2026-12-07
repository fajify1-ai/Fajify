'use client';
import {useEffect,useState} from 'react';
import {APIProvider,APILoadingStatus,Map,Marker,useApiLoadingStatus,useMap} from '@vis.gl/react-google-maps';

export type Coordinates={latitude:number;longitude:number};
export type MapPin=Coordinates&{id:string;name:string};
const mapKey=process.env.NEXT_PUBLIC_FAJI_GOOGLE_MAPS_KEY;
export const isCoordinate=(point:Coordinates|null|undefined):point is Coordinates=>!!point&&Number.isFinite(point.latitude)&&Math.abs(point.latitude)<=90&&Number.isFinite(point.longitude)&&Math.abs(point.longitude)<=180;
const position=(point:Coordinates)=>({lat:point.latitude,lng:point.longitude});

type MapProps={pins:MapPin[];center?:Coordinates|null;onPick?:(point:Coordinates)=>void;onSelect?:(id:string)=>void;children?:React.ReactNode};
export function LocationMap(props:MapProps){
 if(!mapKey)return <p role="status">Google Maps is not configured for this site.</p>;
 return <APIProvider apiKey={mapKey} version="quarterly"><MapPanel {...props}/></APIProvider>;
}
function MapPanel({pins,center,onPick,onSelect,children}:MapProps){
 const status=useApiLoadingStatus();
 if(status===APILoadingStatus.FAILED||status===APILoadingStatus.AUTH_FAILURE)return <p role="alert">Google Maps could not load. Check the connection and reload the page.</p>;
 if(status!==APILoadingStatus.LOADED)return <p role="status">Loading map…</p>;
 const start=isCoordinate(center)?center:pins[0];
 return <>
  <Map aria-label="Location map" style={{width:'100%',height:'clamp(240px, 44vh, 420px)',borderRadius:16,overflow:'hidden'}}
   defaultCenter={start?position(start):{lat:9.08,lng:8.68}} defaultZoom={start?14:6} gestureHandling="cooperative"
   fullscreenControl={false} streetViewControl={false} mapTypeControl={false}
   onClick={event=>{if(onPick&&event.detail.latLng)onPick({latitude:event.detail.latLng.lat,longitude:event.detail.latLng.lng});}}>
   {pins.map(pin=><Marker key={pin.id} title={pin.name} position={position(pin)} draggable={!!onPick}
    onClick={()=>onSelect?.(pin.id)} onDragEnd={event=>{if(onPick&&event.latLng)onPick({latitude:event.latLng.lat(),longitude:event.latLng.lng()});}}/>)}
   {!onPick&&pins.length>1&&<FitPins pins={pins}/>}
   {children}
  </Map>
 </>;
}
function FitPins({pins}:{pins:MapPin[]}){
 const map=useMap();
 useEffect(()=>{
  if(!map)return;
  const latitudes=pins.map(pin=>pin.latitude);
  const longitudes=pins.map(pin=>pin.longitude);
  const bounds={north:Math.max(...latitudes),south:Math.min(...latitudes),east:Math.max(...longitudes),west:Math.min(...longitudes)};
  if(bounds.north!==bounds.south||bounds.east!==bounds.west)map.fitBounds(bounds,40);
 },[map,pins]);
 return null;
}

function CenterOnLocation({point}:{point:Coordinates}){
 const map=useMap();
 useEffect(()=>{
  if(!map)return;
  map.panTo(position(point));
  map.setZoom(15);
 },[map,point]);
 return null;
}

export function LocationPicker({value,onChange,lookup}:{value:Coordinates|null;onChange:(value:Coordinates)=>void;lookup:(input:{query?:string}&Partial<Coordinates>)=>Promise<(Coordinates&{address:string})[]>}){
 const [query,setQuery]=useState('');
 const [suggestions,setSuggestions]=useState<(Coordinates&{address:string})[]>([]);
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const [focus,setFocus]=useState<Coordinates|null>(null);
 const [pending,setPending]=useState<Coordinates|null>(null);
 const pick=(point:Coordinates)=>{if(isCoordinate(point)){setPending(point);setMessage('Confirm the pin when it marks your business premises.');}};
 async function search(reverse=false){
  setBusy(true);setMessage('');setSuggestions([]);
  try{
   const points=await lookup(reverse?(pending??value??{}):{query:query.trim()});
   setSuggestions(points);
   if(!points.length)setMessage('No matching address found. Adjust your search or select a point on the map.');
  }catch(error){setMessage(error instanceof Error?error.message:'Location search failed. Try again.');}finally{setBusy(false);}
 }
 function locate(){
  if(!navigator.geolocation){setMessage('Location access is unavailable. Search or select a point on the map.');return;}
  setBusy(true);setMessage('Requesting device location…');
  navigator.geolocation.getCurrentPosition(({coords})=>{
   const point={latitude:coords.latitude,longitude:coords.longitude};
   pick(point);setFocus(point);setBusy(false);
  },()=>{setMessage('Location access was denied or unavailable. Search or select a point on the map.');setBusy(false);},{enableHighAccuracy:true,timeout:10000,maximumAge:0});
 }
 const pin=pending??value;
 return <section aria-label="Select business location" style={{display:'grid',gap:12}}>
  <label>Search address<input value={query} onChange={event=>setQuery(event.target.value)} maxLength={160} /></label>
  <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
   <button type="button" className="faji-outline" disabled={busy||query.trim().length<3} onClick={()=>void search()}>Search</button>
   <button type="button" className="faji-outline" disabled={busy} onClick={locate}>Use my location</button>
   {pin&&<button type="button" className="faji-outline" disabled={busy} onClick={()=>void search(true)}>Look up pin address</button>}
  </div>
  {suggestions.length>0&&<ul aria-label="Address results">{suggestions.map((item,index)=><li key={index}>
   <button type="button" className="faji-outline" onClick={()=>{setFocus(item);setMessage('Find the premises on the map and select the pin independently.');}}>{item.address}</button>
  </li>)}</ul>}
  <LocationMap pins={pin?[{...pin,id:'premises',name:'Business premises'}]:[]} center={pin} onPick={pick}>
   {focus&&<CenterOnLocation point={focus}/>}
  </LocationMap>
  {message&&<p role="status">{message}</p>}
  {pin&&<p>{pending?'Selected':'Confirmed'}: {pin.latitude.toFixed(6)}, {pin.longitude.toFixed(6)}</p>}
  {pending&&<button type="button" className="faji-primary" onClick={()=>{onChange(pending);setPending(null);setMessage('Business location confirmed.');}}>Confirm location</button>}
 </section>;
}
