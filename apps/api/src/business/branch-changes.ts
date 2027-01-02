import {BranchParams} from './history-contracts';
import {Controller,Get,Inject,Injectable,OnModuleDestroy,Param,ParseUUIDPipe,Req,Res,UseGuards} from '@nestjs/common';
import {ApiBearerAuth,ApiOkResponse,ApiProduces,ApiTags} from '@nestjs/swagger';
import type {Response} from 'express';
import {Client} from 'pg';
import {AccountGuard} from '../auth/account.guard';
import {RequireAccountType} from '../auth/account-type.policy';
import {IdentityGuard} from '../auth/identity.guard';
import type {VerifiedIdentity} from '../auth/identity.types';
import {RequireResource,ResourceGuard} from '../auth/resource.guard';
import {BusinessService} from './business.service';

type Listener={notify:()=>void;close:()=>void};

// A single session per API process, never a checked-out request pool connection.
// A lost connection closes the streams. EventSource reconnects through all guards.
@Injectable()
export class BranchChanges implements OnModuleDestroy {
 private readonly listeners=new Map<string,Set<Listener>>();
 private client?:Client;
 private ready?:Promise<void>;

 private disconnect(client:Client){
  if(this.client!==client)return;
  this.client=undefined;
  this.ready=undefined;
  for(const subscribers of this.listeners.values())for(const subscriber of subscribers)subscriber.close();
  this.listeners.clear();
  void client.end().catch(()=>{});
 }
 onModuleDestroy(){if(this.client)this.disconnect(this.client);}

 subscribe(branch:string,listener:Listener){
  if(!this.client){
   const client=this.client=new Client({connectionString:process.env.FAJI_DATABASE_URL,connectionTimeoutMillis:3000});
   client.on('error',()=>this.disconnect(client));
   client.on('end',()=>this.disconnect(client));
   client.on('notification',event=>{
    if(event.channel!=='faji_branch_changed'||!event.payload)return;
    for(const subscriber of this.listeners.get(event.payload)??[])subscriber.notify();
   });
   this.ready=client.connect().then(async()=>{await client.query('LISTEN faji_branch_changed');})
    .catch(()=>this.disconnect(client));
  }
  const key=branch.toLowerCase();
  const group=this.listeners.get(key)??new Set<Listener>();
  this.listeners.set(key,group);
  group.add(listener);
  return {ready:this.ready,remove:()=>{
   group.delete(listener);
   if(!group.size&&this.listeners.get(key)===group)this.listeners.delete(key);
  }};
 }
}

@ApiTags('merchant-operations') @ApiBearerAuth('session')
@Controller({path:'businesses/:businessId',version:'1'})
@UseGuards(IdentityGuard,AccountGuard,ResourceGuard)
@RequireAccountType('business')
export class BranchChangeController {
 constructor(@Inject(BusinessService)private readonly service:BusinessService,
  @Inject(BranchChanges)private readonly changes:BranchChanges){}

 @Get('branches/:branchId/changes')
 @BranchParams()
 @ApiProduces('text/event-stream')
 @ApiOkResponse({content:{'text/event-stream':{schema:{type:'string',example:'data: changed\n\n'}}}})
 @RequireResource('business','businessId','owner','manager','staff')
 async watch(@Req()request:{identity:VerifiedIdentity},@Res()response:Response,
  @Param('businessId')business:string,@Param('branchId',new ParseUUIDPipe())branch:string){
  const authorize=()=>this.service.authorizeStream(request.identity,business,branch);
  await authorize();
  if(response.destroyed)return;
  response.set({'Content-Type':'text/event-stream','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'});
  response.write('retry: 3000\n\n');
  let checking=false,dirty=false,closed=false;
  let timer:NodeJS.Timeout|undefined;
  const heartbeat=setInterval(()=>response.write(': keepalive\n\n'),15000);
  const lifetime=setTimeout(()=>response.end(),120000);
  const notify=()=>{
   dirty=true;
   if(timer||checking||closed)return;
   timer=setTimeout(async()=>{
    timer=undefined;dirty=false;checking=true;
    try{
     // Revocation, branch grants and account status can change while idle.
     await authorize();
     if(!closed)response.write('data: changed\n\n');
    }catch{response.end();}
    finally{checking=false;if(dirty)notify();}
   },500);
  };
  const subscription=this.changes.subscribe(branch,{notify,close:()=>response.end()});
  response.once('close',()=>{
   closed=true;clearTimeout(timer);clearTimeout(lifetime);clearInterval(heartbeat);subscription.remove();
  });
  await subscription.ready;
  if(!closed&&!response.writableEnded)response.write(': ready\n\n');
 }
}
