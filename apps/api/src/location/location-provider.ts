import {BadRequestException,Inject,Injectable,ServiceUnavailableException} from '@nestjs/common';
import {optionalCoordinates,validCoordinatePair} from './coordinates';
import {MappingBudget} from './mapping-budget';
import type {LocationSearchInput} from './location.dto';

export interface PlaceSearch {
 search(input:LocationSearchInput):Promise<{address:string;latitude:number;longitude:number}[]>;
}

@Injectable()
export class GooglePlaces implements PlaceSearch {
 constructor(@Inject(MappingBudget) private readonly budget:MappingBudget){}
 async search(input:LocationSearchInput){
  const settings=await this.budget.settings();
  const key=settings?settings.server:process.env.FAJI_GOOGLE_MAPS_SERVER_KEY;
  if(!key)throw new ServiceUnavailableException('Location search is not configured');
  const point=optionalCoordinates(input.latitude,input.longitude);
  const query=input.query?.trim();
  if(query&&'latitude' in point||!query&&!('latitude' in point))throw new BadRequestException('Supply a search query or coordinates');
  await this.budget.reserve(query?'text_search':'reverse_geocode',settings);
  try{
   const response=query
    ?await fetch('https://places.googleapis.com/v1/places:searchText',{method:'POST',headers:{
      'Content-Type':'application/json','X-Goog-Api-Key':key,'X-Goog-FieldMask':'places.formattedAddress,places.location',
     },body:JSON.stringify({textQuery:query,regionCode:'NG',pageSize:5}),signal:AbortSignal.timeout(5000),redirect:'error'})
    :await fetch('https://maps.googleapis.com/maps/api/geocode/json?'+new URLSearchParams({latlng:`${point.latitude},${point.longitude}`,key}),{signal:AbortSignal.timeout(5000),redirect:'error'});
   if(!response.ok)throw Error('Provider request failed');
   const data=await response.json() as {places?:unknown[];status?:string;results?:{formatted_address?:string}[]};
   if(query){
    const places:(unknown[])=(data.places??[]);
    return places.flatMap((value)=>{
     const place=value as {formattedAddress?:string;location?:{latitude:number;longitude:number}};
     return place.formattedAddress&&place.location&&validCoordinatePair(place.location.latitude,place.location.longitude)
      ?[{address:place.formattedAddress,...place.location}]:[];
    });
   }
   if(data.status==='ZERO_RESULTS')return [];
   if(data.status!=='OK'||typeof data.results?.[0]?.formatted_address!=='string')throw Error('Reverse lookup failed');
   return [{address:data.results[0].formatted_address,latitude:point.latitude!,longitude:point.longitude!}];
  }catch{throw new ServiceUnavailableException('Location search is temporarily unavailable');}
 }
}
