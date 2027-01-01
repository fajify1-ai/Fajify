export type Capability='tickets'|'reservations'|'both';
export function workspaceCapability(listings:unknown[]):Capability|undefined {
 if(!listings.length)return undefined;
 const valid=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
 const hasCount=(row:Record<string,unknown>,key:string)=>!(key in row)||valid(row[key]);
 if(listings.some(value=>value===undefined||value!==null&&(typeof value!=='object'||Array.isArray(value)||!hasCount(value as Record<string,unknown>,'event')||!hasCount(value as Record<string,unknown>,'service'))))return undefined;
 const rows=listings.filter(value=>value!==null) as {event?:number;service?:number}[];
 const tickets=rows.some(row=>(row.event??0)>0);
 const reservations=rows.some(row=>(row.service??0)>0);
 return tickets&&reservations?'both':tickets?'tickets':reservations?'reservations':undefined;
}
export function workspaceInitials(name:string){return name.trim().split(/\s+/u).slice(0,2).map(word=>Array.from(word)[0]?.toLocaleUpperCase()??'').join('');}

 /** A V2 registration explicitly chooses one workspace, even before a listing exists.
  * Catalogue inference is retained only for legacy businesses without a saved kind. */
 export function registrationCapability(kind:unknown):Capability|undefined {
  return kind==='tickets'?'tickets':kind==='restaurant'?'reservations':undefined;
 }
 export function isTicketWorkspace(kind:unknown,items:readonly {kind?:string}[]|null|undefined):boolean {
  const registered=registrationCapability(kind);
  if(registered)return registered==='tickets';
  return !!items?.some(item=>item.kind==='event')&&items.every(item=>item.kind==='event'||item.kind==='package');
 }
 