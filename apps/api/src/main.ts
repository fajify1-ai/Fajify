import 'reflect-metadata';
import {DATABASE_POOL} from './tokens';
import {requireAdminBaselineSchema} from './admin/admin-baseline-schema';
import {BetterAuthService} from './auth/better-auth.service';
import {NestFactory} from '@nestjs/core';
import {DocumentBuilder,SwaggerModule} from '@nestjs/swagger';
import {ValidationPipe,VersioningType} from '@nestjs/common';
import {RequestContextMiddleware} from './request-context.middleware';
import {HttpErrorFilter} from './http-error.filter';
export function setupApi(app:import('@nestjs/common').INestApplication){
 const context=new RequestContextMiddleware();
 app.use(context.use.bind(context));
 app.setGlobalPrefix('api');
 app.enableVersioning({type:VersioningType.URI,defaultVersion:'1'});
 app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true,transformOptions:{enableImplicitConversion:false}}));
 app.useGlobalFilters(new HttpErrorFilter());
}
export function apiDocument(app:import('@nestjs/common').INestApplication){
 return SwaggerModule.createDocument(app,new DocumentBuilder().setTitle('Faji API').setDescription('Faji server-authoritative API v1').setVersion('1.0.0').addBearerAuth({type:'http',scheme:'bearer',bearerFormat:'Session token'},'session').build());
}
async function bootstrap(){
 const {AppModule}=await import('./app.module');
 const app=await NestFactory.create<import('@nestjs/platform-express').NestExpressApplication>(AppModule,{bufferLogs:true,rawBody:true,bodyParser:false});
 app.use('/api/auth', (req:import('node:http').IncomingMessage,res:import('node:http').ServerResponse,next:(error?:unknown)=>void)=>{if((req as import('node:http').IncomingMessage & {originalUrl:string}).originalUrl.split('?')[0].startsWith('/api/auth/faji/'))return next();app.get(BetterAuthService).handle(req,res).catch(next);});
 app.useBodyParser('json',{limit:'8mb'});
 app.useBodyParser('urlencoded',{extended:true});
 setupApi(app);
 if(process.env.NODE_ENV!=='production') SwaggerModule.setup('api/docs',app,apiDocument(app));
 await requireAdminBaselineSchema(app.get(DATABASE_POOL));
 app.enableShutdownHooks();
 await app.listen(Number(process.env.PORT??3001),'0.0.0.0');
}
if(require.main===module)bootstrap().catch(e=>{console.error('API bootstrap failed',e instanceof Error?e.message:'unknown');process.exitCode=1;});
