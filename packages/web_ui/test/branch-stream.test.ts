import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {allowedRoute,platformProxy} from '../server';

const branch='businesses/merchant/branches/central/';
test('only business-capable sessions can reach branch history and stream GETs',()=>{
 for(const endpoint of ['orders/page','orders/counts','reservations/page','reservations/calendar','tasks','changes']){
  assert.ok(allowedRoute(branch+endpoint,'GET','business'));
  assert.ok(!allowedRoute(branch+endpoint,'GET','customer'));
  assert.ok(!allowedRoute(branch+endpoint,'GET','admin'));
  assert.ok(!allowedRoute(branch+endpoint,'POST','business'));
 }
});

test('event stream forwards only trusted cookies, aborts upstream and drops error bodies',async t=>{
 Object.assign(process.env,{NODE_ENV:'test',FAJI_API_URL:'http://127.0.0.1:3001',FAJI_WEB_ORIGIN:'https://merchant.test'});
 let controller=new AbortController();
 const request=()=>new NextRequest('https://merchant.test/api/platform/'+branch+'changes',{
  signal:controller.signal,headers:{cookie:'private=hidden; __Secure-better-auth.session_token=opaque'},
 });
 let upstream:AbortSignal|null|undefined;
 let status=200;
 t.mock.method(globalThis,'fetch',async (_:unknown,options:RequestInit)=>{
  assert.equal(new Headers(options.headers).get('cookie'),'__Secure-better-auth.session_token=opaque');
  upstream=options.signal;
  return new Response(status===200?'data: changed\n\n':'sensitive error',{
   status,headers:{'content-type':status===200?'text/event-stream; charset=utf-8':'text/plain'},
  });
 });
 const response=await platformProxy(request(),'business');
 assert.equal(response.status,200);
 assert.equal(response.headers.get('content-type'),'text/event-stream');
 assert.match(response.headers.get('cache-control')??'',/no-store/);
 assert.equal(await response.text(),'data: changed\n\n');
 controller.abort();
 assert.equal(upstream?.aborted,true);
 controller=new AbortController();
 status=403;
 const denied=await platformProxy(request(),'business');
 assert.equal(denied.status,403);
 assert.equal(await denied.text(),'');
});
