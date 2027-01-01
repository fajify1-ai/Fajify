export type EventScannerScope={businessId:string;branchId:string;eventId:string;returnTo:'Home'|'Events'};
const uuid4=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const eventScanPrefix='#scan-event/';
/** A refresh must not silently turn an event-specific scan into a general branch scan. */
export function eventScannerHash(scope:EventScannerScope){
 return eventScanPrefix+[scope.businessId,scope.branchId,scope.eventId,scope.returnTo].map(encodeURIComponent).join('/');
}
export function restoreEventScanner(hash:string):EventScannerScope|null{
 if(!hash.startsWith(eventScanPrefix))return null;
 const [businessId,branchId,eventId,returnTo,...extra]=hash.slice(eventScanPrefix.length).split('/');
 if(extra.length||![businessId,branchId,eventId].every(id=>typeof id==='string'&&uuid4.test(id))||(returnTo!=='Home'&&returnTo!=='Events'))return null;
 return {businessId:businessId.toLowerCase(),branchId:branchId.toLowerCase(),eventId:eventId.toLowerCase(),returnTo};
}
export function eventScannerMatches(scope:EventScannerScope|null,businessId:string,branchId:string){
 return !scope||(scope.businessId===businessId&&scope.branchId===branchId);
}
export function admissionPayload(id:string,token:string,eventId?:string){
 return {...(token?{token}:{id}),...(eventId?{eventId}:{})};
}
