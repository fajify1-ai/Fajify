import {Inject,Injectable,Logger,OnModuleDestroy,OnModuleInit} from '@nestjs/common';
import type {Pool} from 'pg';
import {DATABASE_POOL} from '../tokens';
import {merchantInbox} from './merchant-inbox';
import {firebaseSettings} from './firebase-settings';
import {sendNotice} from './fcm';

type Device={subject:string;installation:string;token:string};

@Injectable()
export class BusinessPush implements OnModuleInit,OnModuleDestroy {
 constructor(@Inject(DATABASE_POOL) private readonly pool:Pool){}
 private timer?:NodeJS.Timeout;
 private busy=false;
 onModuleInit(){
  if(process.env.FAJI_BACKGROUND_JOBS_ENABLED==='false')return;
  this.timer=setInterval(()=>void this.tick(),15000);
  this.timer?.unref();
 }
 onModuleDestroy(){clearInterval(this.timer);}

 async tick(){
  if(this.busy)return;
  this.busy=true;
  try {
   const config=await firebaseSettings(this.pool);
   if(!config?.enabled)return;
   const account=config.account;
   await this.pool.query('DELETE FROM merchant_push_devices WHERE expires_at<=now()');
   const batch=await this.pool.query<Device>(`WITH claim AS (
    SELECT token FROM merchant_push_devices WHERE poll_after<=now() AND expires_at>now()
    ORDER BY poll_after LIMIT 40 FOR UPDATE SKIP LOCKED
   ) UPDATE merchant_push_devices d SET poll_after=now()+interval '2 minutes'
     FROM claim WHERE claim.token=d.token RETURNING d.token,d.subject,d.installation`);
   await Promise.all(batch.rows.map(async device=>{
    try {
     // Use the same visibility and read rules as the authenticated inbox.
     const args=[device.subject,null,device.token,device.installation];
     const notice=(await this.pool.query<{id:string}>(merchantInbox+`
      SELECT i.id FROM inbox i
      JOIN merchant_push_devices d ON d.subject=$1 AND d.token=$3 AND d.installation=$4
      JOIN account_access a ON a.identity_subject=d.subject AND NOT a.suspended
      JOIN user_profiles u ON u.identity_subject=d.subject AND NOT u.suspended
      WHERE NOT i.read AND i.created_at>=d.registered_at AND d.expires_at>now()
       AND (d.last_event_at IS NULL OR (i.created_at,i.id)>(d.last_event_at,d.last_event))
      ORDER BY i.created_at DESC,i.id DESC LIMIT 1`,args)).rows[0];
     const keys=[device.token,device.subject,device.installation];
     if(notice){
      if(await sendNotice(account,device.token,device.installation)==='expired'){
       await this.pool.query('DELETE FROM merchant_push_devices WHERE token=$1 AND subject=$2 AND installation=$3',keys);
       return;
      }
      await this.pool.query(merchantInbox+` UPDATE merchant_push_devices d SET last_event=i.id,last_event_at=i.created_at
       FROM inbox i WHERE d.subject=$1 AND d.token=$3 AND d.installation=$4 AND i.id=$5`,[...args,notice.id]);
     }
     await this.pool.query("UPDATE merchant_push_devices SET poll_after=now()+interval '30 seconds' WHERE token=$1 AND subject=$2 AND installation=$3",keys);
    }catch { Logger.warn('Business push retry scheduled','BusinessPush'); }
   }));
  }catch { Logger.warn('Business notification queue unavailable','BusinessPush'); }
  finally {this.busy=false;}
 }
}
