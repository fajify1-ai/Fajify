import {HttpException,HttpStatus,Inject,Injectable,ServiceUnavailableException} from '@nestjs/common';
import type {Pool} from 'pg';
import {DATABASE_POOL} from '../tokens';

import {readMaps,saveMaps,type MapUpdate} from './settings';
const operations={
 web_map:{variable:'FAJI_MAPS_WEB_MONTHLY_LIMIT',ceiling:9000},
 text_search:{variable:'FAJI_MAPS_SEARCH_MONTHLY_LIMIT',ceiling:4500},
 reverse_geocode:{variable:'FAJI_MAPS_REVERSE_MONTHLY_LIMIT',ceiling:9000},
} as const;

@Injectable()
export class MappingBudget {
 constructor(@Inject(DATABASE_POOL) private readonly pool:Pool){}

 settings(){return readMaps(this.pool);}
 update(actor:string,input:MapUpdate){return saveMaps(this.pool,actor,input);}
 async reserve(operation:keyof typeof operations,settings?:Awaited<ReturnType<typeof readMaps>>){
  const {variable,ceiling}=operations[operation];
  const configured=settings?(settings.enabled?500:0):Number(process.env[variable]??0);
  if(!Number.isSafeInteger(configured)||configured<=0||configured>ceiling){
   throw new ServiceUnavailableException('Optional mapping service is disabled');
  }
  let reserved;
  try{
   reserved=await this.pool.query(`INSERT INTO mapping_monthly_usage(month_start,operation,used)
    VALUES(date_trunc('month',statement_timestamp() AT TIME ZONE 'America/Los_Angeles')::date,$1,1)
    ON CONFLICT(month_start,operation) DO UPDATE SET used=mapping_monthly_usage.used+1
    WHERE mapping_monthly_usage.used<$2 RETURNING used`,[operation,configured]);
  }catch{
   throw new ServiceUnavailableException('Mapping usage could not be verified');
  }
  if(!reserved.rowCount)throw new HttpException('Monthly mapping allowance reached',HttpStatus.TOO_MANY_REQUESTS);
 }
}
