import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
const origin=new URL(process.env.FAJI_WEB_TEST_ORIGIN??'http://127.0.0.1:49167');
assert.ok(['localhost','127.0.0.1'].includes(origin.hostname));
const api=createServer((req,res)=>{
 res.setHeader('content-type','application/json');
 if(req.url==='/api/v1/auth/me'&&(req.headers.cookie??'').includes('better-auth.session_token=fajify-local-fixture')){
  res.end(JSON.stringify({subject:'fixture-customer',roles:['customer'],accountType:'customer',memberships:[]}));return;
 }
 res.statusCode=404;res.end(JSON.stringify({message:'Not mocked'}));
});
await new Promise((resolve,reject)=>{api.once('error',reject);api.listen(Number(process.env.FAJI_ACTIVITY_FIXTURE_API_PORT??4191),'127.0.0.1',resolve);});
const uuid=n=>String(n).repeat(8)+'-1111-4111-8111-'+String(n).repeat(12);
const orderId=uuid(1),notificationId=uuid(2),caseId=uuid(3),noticeId=uuid(4),createdAt='2027-01-01T10:00:00Z';
const caseRow={id:caseId,category:'order',resourceId:orderId,subject:'Order fixture help',status:'open',createdAt,updatedAt:createdAt};
let browser,read=false,created=false,closed=false,replies=[],filters=[];
try{
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.addCookies([{name:'better-auth.session_token',value:'fajify-local-fixture',url:origin.origin}]);
 const page=await context.newPage();
 await page.route('**/api/platform/**',route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname.replace('/api/platform/',''),method=request.method();
  const json=value=>route.fulfill({json:value}),list=items=>json({items,nextOffset:null});
  if(path==='customer/notifications'){
   const state=url.searchParams.get('state')??'all';filters.push(state);
   return list((state==='read'&&!read)||(state==='unread'&&read)?[]:[{id:notificationId,resourceType:'order',resourceId:orderId,status:'accepted',title:'Order update',readAt:read?createdAt:null,createdAt}]);
  }
  if(path==='customer/notifications/'+notificationId+'/read'&&method==='PUT'){read=true;return json({ok:true});}
  if(path==='customer/support-notifications')return list(created?[{id:noticeId,caseId,title:'Support reply',readAt:null,createdAt}]:[]);
  if(path==='customer/orders/'+orderId)return json({id:orderId,businessId:uuid(5),branchId:uuid(6),status:'accepted',totalMinor:'250000',currency:'NGN',createdAt,items:[{catalogueId:uuid(7),quantity:1,unitPriceMinor:'250000'}]});
  if(path==='customer/support'&&method==='POST'){
   const input=request.postDataJSON();assert.equal(input.category,'order');assert.equal(input.resourceId,orderId);
   assert.equal(input.subject,caseRow.subject);assert.equal(input.message,'Need help with my order');
   created=true;return json(caseRow);
  }
  if(path==='customer/support')return list(created?[{...caseRow,status:closed?'closed':'open'}]:[]);
  if(path==='customer/support/'+caseId)return json({...caseRow,status:closed?'closed':'open'});
  if(path==='customer/support/'+caseId+'/messages'&&method==='POST'){
   const input=request.postDataJSON();assert.equal(input.message,'Follow up');assert.ok(input.requestKey.length>=8);
   replies.push({id:uuid(8),body:input.message,createdAt});return json(replies[0]);
  }
  if(path==='customer/support/'+caseId+'/messages')return list(replies);
  if(path==='customer/support/'+caseId+'/closure'&&method==='PUT'){closed=true;return json({...caseRow,status:'closed'});}
  assert.equal(method,'GET','No other mutation expected');
  return list([]);
 });
 await page.goto(new URL('/customer#notifications',origin).href);
 await page.getByText('Order update',{exact:true}).waitFor();
 await page.getByRole('tab',{name:'Unread',exact:true}).click();
 await page.getByText('Order update',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Mark as read',exact:true}).click();
 await page.getByRole('tab',{name:'Read',exact:true}).click();
 await page.getByText('Order update',{exact:true}).waitFor();
 assert.ok(filters.includes('unread')&&filters.includes('read'));
 await page.getByRole('button',{name:'View details',exact:true}).click();
 await page.getByText('NGN 2,500.00',{exact:false}).waitFor().catch(async()=>{await page.getByText('Accepted',{exact:true}).waitFor();});
 await page.getByRole('button',{name:'Contact support',exact:true}).click();
 await page.getByLabel('Subject',{exact:true}).fill(caseRow.subject);
 await page.getByLabel('Message',{exact:true}).fill('Need help with my order');
 await page.getByRole('button',{name:'Send support request',exact:true}).click();
 await page.getByRole('heading',{name:caseRow.subject,exact:true}).waitFor();
 await page.getByRole('button',{name:'View conversation',exact:true}).click();
 await page.getByLabel('Reply',{exact:true}).fill('Follow up');
 await page.getByRole('button',{name:'Send reply',exact:true}).click();
 await page.getByText('Follow up',{exact:true}).waitFor();
 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Close case',exact:true}).click();
 await page.getByText(/Closed · order/i).waitFor();
 assert.equal(await page.getByRole('button',{name:'Send reply',exact:true}).count(),0);
 assert.equal(replies.length,1);
 console.log('PASS owner-context notification filters, order detail, contextual support submission, thread reply and closure.');
}finally{
 await browser?.close();
 await new Promise(resolve=>api.close(resolve));
}
