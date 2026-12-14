import {BadRequestException,ServiceUnavailableException} from '@nestjs/common';
import {ApiProperty,ApiPropertyOptional} from '@nestjs/swagger';
import {IsBoolean,IsOptional,Matches} from 'class-validator';
import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto';
import type {Pool} from 'pg';

export class MapUpdate {
 @ApiProperty({type:Boolean}) @IsBoolean() enabled!:boolean;
 @ApiPropertyOptional({type:String,writeOnly:true}) @IsOptional() @Matches(/^AIza[\w-]{35}$/) browser?:string;
 @ApiPropertyOptional({type:String,writeOnly:true}) @IsOptional() @Matches(/^AIza[\w-]{35}$/) server?:string;
}
function secret(){
 const raw=process.env.FAJI_VERIFICATION_ENCRYPTION_KEY;
 if(!raw||!/^[a-f0-9]{64}$/i.test(raw))throw new ServiceUnavailableException('Encryption unavailable');
 return Buffer.from(hkdfSync('sha256',Buffer.from(raw,'hex'),'fajify','mapping-credentials-v1',32));
}
export async function readMaps(pool:Pick<Pool,'query'>){
 const row=(await pool.query('SELECT encrypted_keys,enabled FROM mapping_settings WHERE singleton')).rows[0];
 if(!row)return null;
 const data:Buffer=row.encrypted_keys;
 const decipher=createDecipheriv('aes-256-gcm',secret(),data.subarray(0,12));
 decipher.setAuthTag(data.subarray(12,28));
 const keys=JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString()) as {browser:string;server:string};
 return {...keys,enabled:Boolean(row.enabled)};
}
export async function saveMaps(pool:Pool,actor:string,input:MapUpdate){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SELECT pg_advisory_xact_lock(830754091)");
  const old=await readMaps(c);
  const browser=input.browser??old?.browser,server=input.server??old?.server;
  if(!browser||!server||browser===server||browser===old?.server||server===old?.browser)throw new BadRequestException('Use separate browser and server keys.');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',secret(),iv);
  const data=Buffer.concat([cipher.update(JSON.stringify({browser,server})),cipher.final()]);
  await c.query('INSERT INTO mapping_settings(encrypted_keys,enabled) VALUES($1,$2) ON CONFLICT(singleton) DO UPDATE SET encrypted_keys=excluded.encrypted_keys,enabled=excluded.enabled,updated_at=now()',[Buffer.concat([iv,cipher.getAuthTag(),data]),input.enabled]);
  await c.query("INSERT INTO admin_action_events(actor_subject,operation,resource_type,resource_id,outcome) VALUES($1,'maps.settings_updated','integration','google_maps','applied')",[actor]);
  await c.query('COMMIT');
  return {configured:true,enabled:input.enabled};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
