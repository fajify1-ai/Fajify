import assert from 'node:assert/strict';
import test from 'node:test';
import {FinanceJobs} from '../src/payments/finance-jobs.service';
import {BusinessPush} from '../src/web-completion/business-push';
import {validateEnvironment} from '../src/config';

test('additional private Admin API does not start commerce or push timers when disabled',t=>{
 const before={flag:process.env.FAJI_BACKGROUND_JOBS_ENABLED,env:process.env.NODE_ENV,payment:process.env.FAJI_PAYMENT_MODE};
 process.env.NODE_ENV='staging';process.env.FAJI_PAYMENT_MODE='simulated';
 const timer={unref(){}} as NodeJS.Timeout;
 const start=t.mock.method(globalThis,'setInterval',(()=>timer) as typeof setInterval);
 const stop=t.mock.method(globalThis,'clearInterval',(()=>{}) as typeof clearInterval);
 try{
  const finance=new FinanceJobs(null!,null!,null!,null!,null!);
  const push=new BusinessPush(null!);
  process.env.FAJI_BACKGROUND_JOBS_ENABLED='false';
  finance.onModuleInit();push.onModuleInit();assert.equal(start.mock.callCount(),0);
  delete process.env.FAJI_BACKGROUND_JOBS_ENABLED;
  finance.onModuleInit();push.onModuleInit();assert.equal(start.mock.callCount(),2);
  finance.onModuleDestroy();push.onModuleDestroy();assert.equal(stop.mock.callCount(),2);
 }finally{
  for(const [key,value] of Object.entries({FAJI_BACKGROUND_JOBS_ENABLED:before.flag,NODE_ENV:before.env,FAJI_PAYMENT_MODE:before.payment})){
   if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
 }
});

test('background job flag is strictly validated and existing behavior remains the default',()=>{
 const base={NODE_ENV:'development',FAJI_DATABASE_URL:'postgresql://localhost/faji',REDIS_URL:'redis://localhost',BETTER_AUTH_SECRET:'a'.repeat(32),BETTER_AUTH_URL:'http://localhost:3001',FAJI_WEB_ORIGINS:'http://localhost:3000',FAJI_RIDE_STORAGE_ENABLED:'false'};
 assert.equal(validateEnvironment(base).FAJI_BACKGROUND_JOBS_ENABLED,'true');
 assert.equal(validateEnvironment({...base,FAJI_BACKGROUND_JOBS_ENABLED:'false'}).FAJI_BACKGROUND_JOBS_ENABLED,'false');
 assert.throws(()=>validateEnvironment({...base,FAJI_BACKGROUND_JOBS_ENABLED:'disabled'}));
});
