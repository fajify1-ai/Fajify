'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {money,platform,useResource} from '@faji/web-ui/client';
import type {MerchantRow} from '@faji/web-ui/types';
import {BusinessState} from './BusinessLoading';
import {MediaEditor} from './Features';
type Item=MerchantRow&{description?:string};
function Thumbnail({branch,item}:{branch:string;item:Item}){
 const media=useResource<{data:{items:{url:string;alt:string}[]}}>(branch+'/catalogue/'+item.id+'/media');
 const image=media.data?.data.items[0];
 const [failed,setFailed]=useState(false);
 return <div className="menu-thumbnail">{image&&!failed?<img src={image.url} alt={image.alt} onError={()=>setFailed(true)} referrerPolicy="no-referrer"/>:<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="2"/><path d="m3 18 6-6 4 4 3-3 5 5"/></svg>}</div>;
}
function MenuRow({item,branch,canManage,reload,onEdit}:{item:Item;branch:string;canManage:boolean;reload:()=>void;onEdit:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false);
 async function toggle(){if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await platform(branch+'/catalogue/'+item.id,{published:!item.published},'PATCH');reload();}catch(e){setError(e instanceof Error?e.message:'Unable to update availability.');}finally{lock.current=false;setBusy(false);}}
 return <article className="menu-row"><Thumbnail branch={branch} item={item}/><div className="menu-item-info">{canManage?<button className="menu-item-name" onClick={onEdit}>{item.name}</button>:<h2>{item.name}</h2>}<p>{item.kind}</p><strong>{item.price_minor!=null?money(item.price_minor,item.currency):'Price unavailable'}</strong></div><div className="menu-availability"><button role="switch" aria-checked={!!item.published} aria-label={'Publication of '+item.name} disabled={!canManage||busy} onClick={toggle}><span/></button><small className={item.published?'is-published':''}>{busy?'Saving…':item.published?'Published':'Off'}</small></div>{error&&<p className="menu-error" role="alert">{error}</p>}</article>;
}
function MenuSheet({branch,item,onClose,reload}:{branch:string;item:Item|null;onClose:()=>void;reload:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),lock=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{const el=dialog.current;el?.showModal();return()=>el?.close();},[]);
 async function save(event:FormEvent<HTMLFormElement>){event.preventDefault();if(lock.current)return;const form=new FormData(event.currentTarget),name=String(form.get('name')).trim(),price=String(form.get('price'));const minor=Math.round(Number(price)*100);if(name.length<2||!/^\d+(\.\d{1,2})?$/.test(price)||!Number.isSafeInteger(minor)||minor<0){setError('Enter a valid name and price with up to two decimal places.');return;}lock.current=true;setBusy(true);setError('');try{await platform(branch+'/catalogue'+(item?'/'+item.id:''),item?{name,priceMinor:minor}:{name,priceMinor:minor,description:String(form.get('description')),kind:String(form.get('kind')),currency:'NGN',published:false},item?'PATCH':'POST');reload();onClose();}catch(e){setError(e instanceof Error?e.message:'Unable to save item.');}finally{lock.current=false;setBusy(false);}}
 return <dialog ref={dialog} className="menu-sheet" aria-labelledby="menu-sheet-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}}><div className="menu-handle"/><header><h2 id="menu-sheet-title">{item?'Edit Menu':'Add Menu'}</h2><button disabled={busy} onClick={onClose} aria-label="Close">×</button></header><form onSubmit={save}><label>Item photo</label><div className="menu-photo-note">Manage approved public image URLs in Catalogue media after saving. Direct photo upload is not available.</div><label>Name<input name="name" required minLength={2} maxLength={160} defaultValue={item?.name} placeholder="e.g. Grilled Snapper"/></label>{!item&&<><label>Type<select name="kind" required defaultValue="product"><option value="product">Product</option><option value="service">Service</option><option value="package">Package</option><option value="event">Event</option></select></label><label>Description<textarea name="description" maxLength={4000}/></label></>}<label>Price (NGN)<input name="price" type="number" min="0" step="0.01" required defaultValue={item?.price_minor!=null?Number(item.price_minor)/100:undefined} placeholder="0"/></label><small>Enter the customer-facing price in Nigerian Naira.{!item?' New items start unpublished.':''}</small>{error&&<p role="alert">{error}</p>}<button className="menu-save" disabled={busy} type="submit">{busy?'Saving…':'Save Item'}</button></form></dialog>;
}
export default function MenuView({branch,canManage}:{branch:string;canManage:boolean}){
 const resource=useResource<Item[]>(branch?branch+'/catalogue':null);
 const [sheet,setSheet]=useState<{item:Item|null}|null>(null);
 return <section className="menu-page">{!branch?<p>Select a branch to manage menu items.</p>:<><div className="menu-toolbar"><h2>{resource.data?resource.data.length+' Menu items':'Menu items'}</h2>{canManage&&<button onClick={()=>setSheet({item:null})}>+ Add Menu</button>}</div><BusinessState loading={resource.loading||(!resource.data&&!resource.error)} error={resource.error} retry={resource.reload}>{resource.data?.map(item=><MenuRow key={item.id} item={item} branch={branch} canManage={canManage} reload={resource.reload} onEdit={()=>setSheet({item})}/>)}{resource.data?.length===0&&<p className="menu-photo-note">No menu items yet.</p>}</BusinessState>{canManage&&resource.data&&<MediaEditor branch={branch} items={resource.data}/>}</>}{sheet&&canManage&&branch&&<MenuSheet branch={branch} item={sheet.item} reload={resource.reload} onClose={()=>setSheet(null)}/>}</section>;
}
