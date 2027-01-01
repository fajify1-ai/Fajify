'use client';
import { useBusinessLanguage } from './businessLanguage';

import {useState} from 'react';
import {platform,useResource} from '@faji/web-ui/client';
import {LocationMap,LocationPicker,isCoordinate,type Coordinates} from '@faji/web-ui/location';
import {BusinessState} from './BusinessLoading';

type Location=Coordinates&{address:string;city:string;area:string;landmark:string};
type Revision={id:string;revision:number;status:'draft'|'pending'|'rejected'|'approved';proposed:Location;reason:string|null};
type BranchView={approved:Partial<Location>;proposal:Revision|null;history:Revision[]};
export function BranchLocation({branch,allowManual=false}:{branch:string;allowManual?:boolean}){
 const path=branch+'/location';
 const resource=useResource<BranchView>(path);
 return <BusinessState loading={resource.loading} error={resource.error} retry={resource.reload}>
  {resource.data&&<LocationForm key={path+JSON.stringify(resource.data)} path={path} data={resource.data} reload={resource.reload} allowManual={allowManual}/>}
 </BusinessState>;
}
function LocationForm({path,data,reload,allowManual}:{path:string;data:BranchView;reload:()=>void;allowManual:boolean}){
  const { tr } = useBusinessLanguage();
 const [pending,setPending]=useState(false);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const proposal=data.proposal,initial=proposal?.proposed??(data.history[0]?.status==="rejected"?data.history[0].proposed:data.approved);
 const [location,setLocation]=useState<Partial<Location>>(initial);
 const [manual,setManual]=useState(false);
 const [lat,setLat]=useState(initial.latitude==null?'':String(initial.latitude)),[lng,setLng]=useState(initial.longitude==null?'':String(initial.longitude));
 const manualPoint=lat.trim()&&lng.trim()?{latitude:Number(lat),longitude:Number(lng)}:null;
 const point=manual?isCoordinate(manualPoint)?manualPoint:null:isCoordinate(location as Coordinates)?location as Coordinates:null;
 const canSave=!!(point&&location.address&&location.city&&location.area&&!pending&&!busy);
 async function save(submit:boolean){
  if(!point||!canSave){setMessage(tr("Confirm the business location first."));return;}
  setBusy(true);setMessage('');
  try{
   const draft=await platform<Revision>(path+'/draft',{
    address:location.address,city:location.city,area:location.area,landmark:location.landmark??'',
    latitude:point.latitude,longitude:point.longitude,revision:proposal?.revision??0,
   },'PUT');
   if(submit)await platform(path+'/'+draft.id+'/submit',{revision:draft.revision});
   reload();
  }catch(error){setMessage(error instanceof Error?error.message:tr("The location could not be saved."));}
  finally{setBusy(false);}
 }
 const approved=data.approved as Location;
 const hasCurrentLocation=Boolean(approved.address?.trim())||isCoordinate(approved);
 return <section className="faji-card branch-location-review">
  <h2>{tr("Branch location")}</h2>
  {hasCurrentLocation&&<p>{tr("Current address:") + " "} {approved.address||tr("Address unavailable")}</p>}
  {proposal?.status==='pending'&&!hasCurrentLocation&&<p>{tr("Proposed address:") + " "} {proposal.proposed.address}</p>}
  {isCoordinate(approved)&&<LocationMap translate={tr} pins={[{id:'approved',name:tr('Current location'),...approved}]}/>}
  {proposal?.status==='pending'?<p role="status">{hasCurrentLocation
    ? tr("Location change awaiting review. The current location remains in effect.")
    : tr("This branch’s first location is awaiting review. The branch will become active after approval.")}</p>:
   <form className="faji-stack" onSubmit={event=>{event.preventDefault();void save((event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='submit');}}>
    <h3>{tr("Propose a location")}</h3>
    <LocationPicker translate={tr} address={location.address} onPending={setPending} value={point}
     onUnresolvedPoint={allowManual?p=>{setLat(String(p.latitude));setLng(String(p.longitude));setLocation(old=>({...old,...p}));setManual(true);setPending(false);}:undefined} onConfirm={place=>{setLocation({...place,landmark:''});setManual(false);}} lookup={input=>platform('business/onboarding/location-search',input)}/>
    {allowManual&&<><button className="faji-outline" type="button" onClick={()=>{setManual(v=>!v);setPending(false);}}>{manual?'Use map instead':'Enter location manually'}</button>{manual&&<div className="faji-stack"><label>Address<input value={location.address??''} onChange={e=>setLocation(old=>({...old,address:e.target.value}))} maxLength={1000}/></label><label>City<input value={location.city??''} onChange={e=>setLocation(old=>({...old,city:e.target.value}))} maxLength={120}/></label><label>Area / LGA<input value={location.area??''} onChange={e=>setLocation(old=>({...old,area:e.target.value}))} maxLength={120}/></label><label>Latitude<input value={lat} onChange={e=>setLat(e.target.value)} inputMode="decimal"/></label><label>Longitude<input value={lng} onChange={e=>setLng(e.target.value)} inputMode="decimal"/></label></div>}</>}
    <div className="flex flex-wrap gap-2">
     <button className="faji-outline" type="submit" disabled={!canSave}>{tr("Save draft")}</button>
     <button className="faji-primary" type="submit" value="submit" disabled={!canSave}>{tr("Submit for review")}</button>
    </div>
    {message&&<p role="alert">{message}</p>}
   </form>}
  {data.history.length>0&&<><h3>{tr("Location history")}</h3><ul>{data.history.map(row=><li key={row.id}>{row.proposed.address} · {tr({draft:"Draft",pending:"Under review",rejected:"Rejected",approved:"Approved"}[row.status])}{row.reason&&` — ${row.reason}`}</li>)}</ul></>}
 </section>;
}
