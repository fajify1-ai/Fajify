'use client';
import {useState} from 'react';
import {platform,useResource} from '@faji/web-ui/client';
import {LocationMap,LocationPicker,isCoordinate,type Coordinates} from '@faji/web-ui/location';
import {BusinessState} from './BusinessLoading';

type Location=Coordinates&{address:string;city:string;area:string;landmark:string};
type Revision={id:string;revision:number;status:'draft'|'pending'|'rejected'|'approved';proposed:Location;reason:string|null};
type BranchView={approved:Partial<Location>;proposal:Revision|null;history:Revision[]};
export function BranchLocation({branch}:{branch:string}){
 const path=branch+'/location';
 const resource=useResource<BranchView>(path);
 return <BusinessState loading={resource.loading} error={resource.error} retry={resource.reload}>
  {resource.data&&<LocationForm key={path+JSON.stringify(resource.data)} path={path} data={resource.data} reload={resource.reload}/>}
 </BusinessState>;
}
function LocationForm({path,data,reload}:{path:string;data:BranchView;reload:()=>void}){
 const [pending,setPending]=useState(false);
 const [point,setPoint]=useState<Coordinates|null>(()=>isCoordinate(data.proposal?.proposed)?data.proposal.proposed:isCoordinate(data.approved as Location)?data.approved as Location:null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const proposal=data.proposal,initial=proposal?.proposed??(data.history[0]?.status==="rejected"?data.history[0].proposed:data.approved);
 const [address,setAddress]=useState(initial.address??'');
 async function save(form:HTMLFormElement,submit:boolean){
  if(!point||pending){setMessage('Confirm the location pin first.');return;}
  setBusy(true);setMessage('');
  const fields=new FormData(form);
  try{
   const draft=await platform<Revision>(path+'/draft',{
    address:fields.get('address'),city:fields.get('city'),area:fields.get('area'),landmark:fields.get('landmark'),
    latitude:point.latitude,longitude:point.longitude,revision:proposal?.revision??0,
   },'PUT');
   if(submit)await platform(path+'/'+draft.id+'/submit',{revision:draft.revision});
   reload();
  }catch(error){setMessage(error instanceof Error?error.message:'The location could not be saved.');}
  finally{setBusy(false);}
 }
 const approved=data.approved as Location;
 const hasCurrentLocation=Boolean(approved.address?.trim())||isCoordinate(approved);
 return <section className="faji-card branch-location-review">
  <h2>Branch location</h2>
  {hasCurrentLocation&&<p>Current address: {approved.address||'Address unavailable'}</p>}
  {proposal?.status==='pending'&&!hasCurrentLocation&&<p>Proposed address: {proposal.proposed.address}</p>}
  {isCoordinate(approved)&&<LocationMap pins={[{id:'approved',name:'Current location',...approved}]}/>}
  {proposal?.status==='pending'?<p role="status">{hasCurrentLocation
    ? 'Location change awaiting review. The current location remains in effect.'
    : 'This branch’s first location is awaiting review. The branch will become active after approval.'}</p>:
   <form className="faji-stack" onSubmit={event=>{event.preventDefault();void save(event.currentTarget,(event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='submit');}}>
    <h3>Propose a location</h3>
    <label>Address<input name="address" required maxLength={1000} value={address} onChange={event=>setAddress(event.target.value)}/></label>
    <label>City<input name="city" required maxLength={120} defaultValue={initial.city??''}/></label>
    <label>LGA / Area<input name="area" required maxLength={120} defaultValue={initial.area??''}/></label>
    <label>Closest landmark<input name="landmark" maxLength={300} defaultValue={initial.landmark??''}/></label>
    <LocationPicker address={address} onPending={setPending} value={point} onChange={setPoint} onAddress={setAddress} lookup={input=>platform('business/onboarding/location-search',input)}/>
    <div className="flex flex-wrap gap-2">
     <button className="faji-outline" type="submit" disabled={busy||!point||pending}>Save draft</button>
     <button className="faji-primary" type="submit" value="submit" disabled={busy||!point||pending}>Submit for review</button>
    </div>
    {message&&<p role="alert">{message}</p>}
   </form>}
  {data.history.length>0&&<><h3>Location history</h3><ul>{data.history.map(row=><li key={row.id}>{row.proposed.address} · {row.status}{row.reason&&` — ${row.reason}`}</li>)}</ul></>}
 </section>;
}
