export type EventVenue={venue_address?:string|null;venue_latitude?:number|null;venue_longitude?:number|null};
export function eventVenueLabel(row:EventVenue|undefined,fallback?:string){
 if(row?.venue_address?.trim())return row.venue_address.trim();
 if(typeof row?.venue_latitude==='number'&&typeof row.venue_longitude==='number')return row.venue_latitude.toFixed(5)+', '+row.venue_longitude.toFixed(5);
 return fallback?.trim()||undefined;
}
