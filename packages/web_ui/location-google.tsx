'use client';
import {useEffect,useState} from 'react';
import {APIProvider,APILoadingStatus,Map,Marker,useApiLoadingStatus,useMap} from '@vis.gl/react-google-maps';
import {isCoordinate,untranslatedLocationCopy,type Coordinates,type MapPin,type MapProps} from './location';

const position=(point:Coordinates)=>({lat:point.latitude,lng:point.longitude});

export default function GoogleLocationMap({apiKey,...props}:MapProps&{apiKey:string}){
 return <APIProvider apiKey={apiKey} version="quarterly"><MapPanel {...props}/></APIProvider>;
}
function MapPanel({pins,center,onPick,onSelect,focus,fallbackText,variant,translate:tr=untranslatedLocationCopy}:MapProps){
 const status=useApiLoadingStatus();
 const [timedOut,setTimedOut]=useState(false);
 useEffect(()=>{
  if(status===APILoadingStatus.LOADED)return;
  const timeout=setTimeout(()=>setTimedOut(true),12_000);
  return ()=>clearTimeout(timeout);
 },[status]);
 if(status===APILoadingStatus.FAILED||status===APILoadingStatus.AUTH_FAILURE)return <p className="location-map-error" role="alert">{tr("Google Maps could not load.")} {fallbackText ?? tr("Check your connection and reload the page.")}</p>;
 if(status!==APILoadingStatus.LOADED)return timedOut?<p role="status">{tr("The map is taking longer than expected. You can continue without it.")}</p>:<p role="status">{tr("Loading map…")}</p>;
 const start=isCoordinate(center)?center:pins[0];
 return <>
  <Map aria-label={tr("Location map")} style={{width:'100%',height:variant==='registration'?'200px':'clamp(240px, 44vh, 420px)',borderRadius:16,overflow:'hidden'}}
   defaultCenter={start?position(start):{lat:9.08,lng:8.68}} defaultZoom={start?14:6} gestureHandling="cooperative"
   fullscreenControl={false} streetViewControl={false} mapTypeControl={false}
   onClick={event=>{if(onPick&&event.detail.latLng)onPick({latitude:event.detail.latLng.lat,longitude:event.detail.latLng.lng});}}>
   {pins.map(pin=><Marker key={pin.id} title={pin.name} position={position(pin)} draggable={!!onPick}
    onClick={()=>onSelect?.(pin.id)} onDragEnd={event=>{if(onPick&&event.latLng)onPick({latitude:event.latLng.lat(),longitude:event.latLng.lng()});}}/>)}
   {!onPick&&pins.length>0&&<FitPins pins={pins}/>}
   {focus&&<CenterOnLocation point={focus}/>}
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
  else map.panTo(position(pins[0]));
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

