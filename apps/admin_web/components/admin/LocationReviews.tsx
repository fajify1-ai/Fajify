'use client';
import {useCallback,useEffect,useState} from 'react';
import {LocationMap,isCoordinate,type Coordinates} from '@faji/web-ui/location';
import {adminRequest} from '../../lib/admin-api';
import {Button} from '../ui/button';

type Location=Coordinates&{address:string;city:string;area:string;landmark:string};
type Review={id:string;revision:number;branch_name:string;previous:Location;proposed:Location};
export function ReviewLocation({title,location}:{title:string;location?:Partial<Location>|null}){
 return <section className="space-y-2 rounded-xl border bg-muted/20 p-4">
  <h3 className="font-semibold">{title}</h3>
  <p>{[location?.address,location?.city,location?.area,location?.landmark].filter(Boolean).join(' · ')||'Address unavailable'}</p>
  {isCoordinate(location as Location)?<>
   <p>{location!.latitude}, {location!.longitude}</p>
   <LocationMap pins={[{id:'location',name:title,latitude:location!.latitude!,longitude:location!.longitude!}]}/>
  </>:<p className="text-muted-foreground">No valid coordinates were supplied.</p>}
 </section>;
}
export default function LocationReviews(){
 const [items,setItems]=useState<Review[]>([]),[offset,setOffset]=useState<number|null>(null);
 const [selected,setSelected]=useState<Review|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=useCallback(async(start=0)=>{
  setBusy(true);setError('');
  try{
   const page=await adminRequest<{items:Review[];nextOffset:number|null}>(`admin/governance/location-reviews?offset=${start}`);
   setItems(current=>start?[...current,...page.items]:page.items);
   setOffset(page.nextOffset);
  }catch(error){setError(error instanceof Error?error.message:'The location review queue is unavailable.');}
  finally{setBusy(false);}
 },[]);
 useEffect(()=>{void load();},[load]);
 return <section className="mt-6 space-y-3 rounded-xl border p-4">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h2 className="font-semibold">Branch location changes</h2>
   {!selected&&<Button type="button" variant="outline" disabled={busy} onClick={()=>void load()}>Refresh location reviews</Button>}
  </div>
  {!items.length&&!busy&&!error&&<p>No location changes awaiting review.</p>}
  {!selected&&items.map(item=><Button key={item.id} type="button" variant="outline" onClick={()=>setSelected(item)}>Review {item.branch_name}</Button>)}
  {!selected&&offset!==null&&<Button type="button" variant="outline" disabled={busy} onClick={()=>void load(offset)}>Load more</Button>}
  {selected&&<div className="space-y-4">
   <Button type="button" variant="outline" onClick={()=>{setSelected(null);void load();}}>Back to location reviews</Button>
   <div className="grid gap-3 lg:grid-cols-2">
    <ReviewLocation title="Current location" location={selected.previous}/>
    <ReviewLocation title="Proposed location" location={selected.proposed}/>
   </div>
   <form className="space-y-3" onSubmit={async event=>{
    event.preventDefault();setBusy(true);setError('');
    const form=new FormData(event.currentTarget),decision=(event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    try{await adminRequest(`admin/governance/location-reviews/${selected.id}/decision`,{decision,revision:selected.revision,reason:form.get('reason')});setSelected(null);await load();}
    catch(error){setError(error instanceof Error?error.message:'Unable to record decision');}finally{setBusy(false);}
   }}>
    <label className="block">Decision reason<textarea name="reason" required minLength={8} maxLength={500} className="block w-full rounded-md border bg-background p-2"/></label>
    <div className="flex flex-wrap gap-2"><Button type="submit" value="approved" disabled={busy}>Approve location</Button><Button type="submit" value="rejected" variant="destructive" disabled={busy}>Reject location</Button></div>
   </form>
  </div>}
  {busy&&<p role="status">Loading location review…</p>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
