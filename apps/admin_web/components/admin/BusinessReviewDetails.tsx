'use client';

import {useEffect,useRef,useState,type ReactNode} from 'react';
import {CheckCircle2,Download,Eye} from 'lucide-react';
import {Button} from '../ui/button';
import {ReviewLocation} from './LocationReviews';
import type {ApplicationDetails} from './types';

const documentLabels:Record<string,string>={
 business_registration:'Corporate registration (CAC)',business_nin:'National ID (NIN) — business evidence',business_passport:'International passport — business evidence',business_drivers_license:'Driver’s license — business evidence',business_photo:'Business photo',
 account_identity:'Government-issued identity document',business_video:'Business video',business_document:'Supporting document',
};
const imageTypes=['image/jpeg','image/png'];
const readable=(value?:string|null)=>value?value.replaceAll('_',' ').replace(/^./,letter=>letter.toUpperCase()):'Not provided';
const date=(value?:string|null)=>value?new Intl.DateTimeFormat('en',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'Not submitted';
type Document=ApplicationDetails['verificationDocuments'][number];
type FileData={name:string;mime:string;base64:string};
type Loaded={name:string;mime:string;bytes:Uint8Array<ArrayBuffer>};

export function approvalRequirements(detail:ApplicationDetails){
 return [
  {label:'Account identity verified',met:detail.accountKycStatus==='verified'},
  {label:'CAC or alternative ID evidence',met:detail.verificationDocuments.some(file=>['business_registration','business_nin','business_passport','business_drivers_license'].includes(file.documentType)&&[...imageTypes,'application/pdf'].includes(file.mime))},
  ...(detail.application?.v2?.kind==='tickets'?[]:[{label:'At least one business photo',met:detail.verificationDocuments.some(file=>file.documentType==='business_photo'&&imageTypes.includes(file.mime))}]),
 ];
}

function Section({title,children}:{title:string;children:ReactNode}){
 return <section className="space-y-3 rounded-xl border bg-muted/20 p-4"><h3 className="text-sm font-semibold">{title}</h3>{children}</section>;
}
function Fields({items}:{items:[string,string|undefined|null][]}){
 return <dl className="grid gap-4 sm:grid-cols-2">{items.map(([label,value])=><div className="min-w-0" key={label}>
  <dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value||'Not provided'}</dd>
 </div>)}</dl>;
}

export function BusinessReviewDetails({detail,retrieve}:{detail:ApplicationDetails;retrieve:(id:string)=>Promise<FileData>}){
 const application=detail.application;
 return <div className="space-y-4">
  <Section title="Application overview"><Fields items={[
   ['Business name',detail.displayName],['Application reference',detail.id],['Submitted',date(detail.submittedAt??detail.createdAt)],
   ['Application review',readable(detail.status)],['Account identity',readable(detail.accountKycStatus)],
   ['Business verification',detail.status==='approved'?'Verified':detail.status==='rejected'?'Corrections required':'Awaiting review'],
  ]}/></Section>
  {application?<div className="grid gap-4 lg:grid-cols-2">
   <Section title="Business information"><Fields items={[
    ['Category',readable(application.category)],['Scale',readable(application.scale)],
    ['Registration number',application.business?.registrationNumber],...(application.business?.certificateName?[['Business name on certificate',application.business.certificateName] as [string,string]]:[]),['Registered address',application.business?.address],
    ['Requested services',application.services?.map(readable).join(', ')],
   ]}/></Section>
   <Section title="Contact information"><Fields items={[
    ['Full name',application.contact?.fullName],['Email address',application.contact?.email],['Phone number',application.contact?.phone],
   ]}/></Section>
   {application.v2?.kind!=='tickets'&&<Section title="Location information"><Fields items={[
    ['City',application.location?.city],['Area',application.location?.area],
    ['Address',application.location?.address??application.business?.address],['Landmark',application.location?.landmark],
   ]}/></Section>}
  </div>:<p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">This application has no submitted form details.</p>}
  {application&&application.v2?.kind!=='tickets'&&<ReviewLocation title="Submitted location" location={{...application.location,address:application.business?.address}}/>}
  <Section title="Verification documents">
   {detail.verificationDocuments.length?detail.verificationDocuments.map(file=><DocumentRow key={file.id} file={file} status={detail.status} retrieve={retrieve}/>):<p className="text-sm text-muted-foreground">No documents have been uploaded.</p>}
  </Section>
  <Section title="Application activity history">
   {detail.history?.length?<ol className="space-y-3">{detail.history.map((item,index)=><li key={`${item.reviewedAt}-${index}`} className="border-l-2 border-border pl-3">
    <p className="text-sm font-semibold">{item.reviewedAt?'Administrative review':item.resubmittedAt?'Application correction':'Activity record'}</p>
    <p className="mt-1 text-xs text-muted-foreground">{date(item.reviewedAt??item.resubmittedAt)}</p>
    {item.reviewReason&&<p className="mt-1 break-words text-sm">{item.reviewReason}</p>}
    {item.reviewerSubject&&<p className="mt-1 text-xs text-muted-foreground">Administrator: {item.reviewerSubject}</p>}
   </li>)}</ol>:<p className="text-sm text-muted-foreground">No prior review history is recorded.</p>}
  </Section>
  <Section title="Review and decision">
   <ul className="space-y-2 text-sm">{approvalRequirements(detail).map(item=><li className="flex items-center gap-2" key={item.label}>
    {item.met&&<CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true"/>}
    <span><strong>{item.met?'Complete':'Outstanding'}:</strong> {item.label}</span>
   </li>)}</ul>
   {detail.reviewReason&&<p className="whitespace-pre-wrap break-words text-sm"><strong>{detail.status==='rejected'?'Corrections requested':'Review notes'}:</strong> {detail.reviewReason}</p>}
  </Section>
 </div>;
}

export function DocumentRow({file,status,retrieve}:{file:Document;status:string;retrieve:(id:string)=>Promise<FileData>}){
 const [preview,setPreview]=useState<Loaded|null>(null);
 const [busy,setBusy]=useState<'preview'|'download'|null>(null);
 const [error,setError]=useState('');
 const canPreview=[...imageTypes,'application/pdf'].includes(file.mime);
 async function open(action:'preview'|'download'){
  setBusy(action);setError('');
  try{
   const result=await retrieve(file.id);
   if(result.mime!==file.mime)throw Error('The stored file format does not match the document record.');
   const bytes=Uint8Array.from(atob(result.base64),character=>character.charCodeAt(0));
   if(!bytes.length)throw Error('The stored file is empty.');
   if(action==='preview'){setPreview({name:result.name,mime:result.mime,bytes});return;}
   const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
   const link=document.createElement('a');
   link.href=url;link.download=result.name;link.click();
   window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(error){setError(error instanceof Error?error.message:'The document could not be retrieved.');}
  finally{setBusy(null);}
 }
 return <article className="space-y-3 rounded-lg border bg-background p-3">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div className="min-w-0"><p className="text-sm font-semibold">{documentLabels[file.documentType]??'Supporting document'}</p>
    <p className="break-all text-sm">{file.name}</p>
    <p className="mt-1 text-xs text-muted-foreground">{file.mime.split('/').at(-1)?.toUpperCase()}{file.sizeBytes!=null&&` · ${Math.ceil(file.sizeBytes/1024).toLocaleString()} KB`}{file.createdAt&&` · ${date(file.createdAt)}`}</p>
    <p className="mt-1 text-xs text-muted-foreground">{status==='approved'?'Application approved':status==='rejected'?'Application needs corrections':'Submitted for review'}</p>
   </div>
   <div className="flex flex-wrap gap-2">
    {canPreview&&<Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={()=>preview?setPreview(null):void open('preview')}><Eye className="size-4"/>{preview?'Close preview':'View document'}</Button>}
    <Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={()=>void open('download')}><Download className="size-4"/>Download</Button>
   </div>
  </div>
  {busy&&<p role="status" className="text-sm text-muted-foreground">Retrieving document…</p>}
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {preview&&(preview.mime==='application/pdf'?<PdfPreview file={preview}/>:<ImagePreview file={preview}/>)}
 </article>;
}

function ImagePreview({file}:{file:Loaded}){
 const [src,setSrc]=useState('');
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  const url=URL.createObjectURL(new Blob([file.bytes],{type:file.mime}));
  setSrc(url);
  return ()=>URL.revokeObjectURL(url);
 },[file]);
 if(failed)return <p role="alert" className="text-sm">This image cannot be previewed. Download the original to inspect it.</p>;
 // A private object URL is local to this browser and is never sent to an image optimizer.
 // eslint-disable-next-line @next/next/no-img-element
 return src&&<img className="mx-auto max-h-[55vh] max-w-full object-contain" src={src} alt={file.name} onError={()=>setFailed(true)}/>;
}

function PdfPreview({file}:{file:Loaded}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const [page,setPage]=useState(1),[pages,setPages]=useState(0),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{
  let active=true;
  let dispose:(()=>void)|undefined;
  setLoading(true);setError('');
  void (async()=>{
   const pdf=await import('pdfjs-dist');
   if(!active)return;
   pdf.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();
   const task=pdf.getDocument({data:file.bytes.slice(),enableXfa:false,disableFontFace:true});
   dispose=()=>{void task.destroy().catch(()=>{});};
   const document=await task.promise;
   if(!active||!canvas.current)return;
   setPages(document.numPages);
   const current=await document.getPage(page);
   if(!active||!canvas.current)return;
   const original=current.getViewport({scale:1});
   const viewport=current.getViewport({scale:Math.min(2,1600/Math.max(original.width,original.height))});
   canvas.current.width=viewport.width;canvas.current.height=viewport.height;
   await current.render({canvas:canvas.current,viewport}).promise;
   if(active)setLoading(false);
  })().catch(()=>{if(active){setLoading(false);setError('This PDF cannot be previewed. Download the original to inspect it.');}});
  return ()=>{active=false;dispose?.();};
 },[file,page]);
 return <div className="space-y-2">
  {loading&&<p role="status" className="text-sm">Rendering PDF…</p>}
  {error&&<p role="alert" className="text-sm">{error}</p>}
  <canvas hidden={loading||!!error} ref={canvas} role="img" aria-label={`Page ${page} of ${file.name}`} className="mx-auto max-w-full bg-white"/>
  {pages>1&&<div className="flex flex-wrap items-center justify-center gap-2">
   <Button type="button" size="sm" variant="outline" disabled={page<=1||loading} onClick={()=>setPage(page-1)}>Previous page</Button>
   <span className="text-sm">Page {page} of {pages}</span>
   <Button type="button" size="sm" variant="outline" disabled={page>=pages||loading} onClick={()=>setPage(page+1)}>Next page</Button>
  </div>}
 </div>;
}
