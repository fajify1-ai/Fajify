// Boot either built API revision with the same local-only test configuration.
// Use a clean shell and synthetic credentials. No external delivery workers.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {Pool} from 'pg';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';

async function run(){
 assert.equal(process.env.NODE_ENV,'test');
 const port=Number(process.argv[2]);
 assert.ok(Number.isInteger(port)&&port>=1024&&port<=65535);
 const url=new URL(process.env.FAJI_RUNTIME_DATABASE_URL!);
 assert.equal(url.hostname,'127.0.0.1');
 const pool=new Pool({connectionString:url.href,connectionTimeoutMillis:3000});
 try{await assertDisposable(pool);}finally{await pool.end();}
 Object.assign(process.env,{
  FAJI_DATABASE_URL:url.href,FAJI_PAYMENT_MODE:'simulated',FAJI_BACKGROUND_JOBS_ENABLED:'false',
  FAJI_EMAIL_DELIVERY_ENABLED:'false',FAJI_SMS_DELIVERY_ENABLED:'false',
  BETTER_AUTH_URL:'http://127.0.0.1:'+port,FAJI_WEB_ORIGINS:'http://localhost:3000,https://localhost',
 });
 const load=createRequire(resolve(process.argv[3]??'.','package.json'));
 load('reflect-metadata');
 const {NestFactory}=load('@nestjs/core'),{AppModule}=load('./dist/app.module');
 const {setupApi,installApiJsonParsers}=load('./dist/main');
 const {BetterAuthService}=load('./dist/auth/better-auth.service');
 const app=await NestFactory.create(AppModule,{rawBody:true,bodyParser:false,logger:['error']});
 app.use('/api/auth',(req:{originalUrl:string},res:unknown,next:(error?:unknown)=>void)=>{
  if(req.originalUrl.startsWith('/api/auth/faji/'))return next();
  app.get(BetterAuthService).handle(req,res).catch(next);
 });
 installApiJsonParsers(app);
 setupApi(app);
 await app.listen(port,'127.0.0.1');
 console.log('Ready on loopback port',port);
}
void run();
