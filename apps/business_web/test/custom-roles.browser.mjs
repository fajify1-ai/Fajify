// Production unified build against disposable synthetic API; no live account or provider.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const origin=process.env.DOOR_WEB_ORIGIN??'http://127.0.0.1:3198',port=Number(process.env.DOOR_API_PORT??4198);
assert.ok(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const sessionCookie=new URL(origin).protocol==='https:'?'__Secure-better-auth.session_token':'better-auth.session_token';
const business='11111111-1111-4111-8111-111111111111',branch='22222222-2222-4222-8222-222222222222',roleId='33333333-3333-4333-8333-333333333333',other='44444444-4444-4444-8444-444444444444',grantId='55555555-5555-4555-8555-555555555555',item='66666666-6666-4666-8666-666666666666';
const root='businesses/'+business,path=root+'/branches/'+branch+'/custom-work';
let revoked=false,name='Fresh menu',role=null,granted=false,expiresAt=null;
const expiryText=new Date(Date.now()+25*3600000).toISOString().slice(0,16);
const expectedExpiry=new Date(expiryText+':00+01:00').toISOString();
const requests=[];
const api=createServer(async(req,res)=>{
 const rawPath=new URL(req.url,'http://localhost').pathname,pathname=rawPath.replace(/^\/api\/v1\//,'');
 const custom=(req.headers.cookie??'').includes('better-auth.session_token=custom'),subject=custom?'custom-fixture':'owner-fixture';
 const identity={subject,accountType:'business',roles:[],memberships:custom?[]:[{resourceType:'business',resourceId:business,role:'owner',status:'approved'}],accountKyc:{status:'verified',rejection_reason:null},doorEvents:[],merchantAssignments:custom&&granted&&!revoked?[{grantId,businessId:business,branchId:branch,businessName:'Fixture business',branchName:'Lagos',roleName:role.name,permissions:role.permissions,expiresAt}]:[]};
 let status=200,body;requests.push({custom,pathname,method:req.method});
 const input=async()=>{let raw='';for await(const chunk of req)raw+=chunk;return JSON.parse(raw);};
 if(rawPath==='/api/auth/get-session')body={user:{id:subject,name:'Fixture',email:subject+'@example.invalid',emailVerified:true,accountType:'business'},session:{userId:subject}};
 else if(pathname==='auth/me')body=identity;
 else if(pathname===path+'/catalogue'&&custom&&!revoked)body={items:[{id:item,name,kind:'service',published:false,priceMinor:'100',currency:'NGN'}]};
 else if(pathname===path+'/catalogue/'+item+'/name'&&custom&&!revoked){const data=await input();requests.at(-1).input=data;name=data.name;body={id:item,name};}
 else if(custom){status=403;body={message:'Scope denied'};}
 else if(pathname===root+'/custom-roles'){
  if(req.method==='POST'){const data=await input();requests.at(-1).input=data;role={id:roleId,...data,version:1};body=role;}
  else body={roles:role?[role]:[],grants:granted?[{id:grantId,roleId,roleName:role.name,branchId:branch,branchName:'Lagos',email:'custom-fixture@example.invalid',expiresAt,status:revoked?'revoked':'active'}]:[]};
 }
 else if(pathname===root+'/custom-roles/'+roleId&&req.method==='PATCH'){
  const data=await input();requests.at(-1).input=data;
  if(data.version!==role.version){status=409;body={message:'Role changed'};}else{role={id:roleId,name:data.name,permissions:data.permissions,version:data.version+1};body=role;}
 }
 else if(pathname===root+'/custom-grants'&&req.method==='POST'){
  const data=await input();requests.at(-1).input=data;
  if(data.roleId!==roleId||data.branchId!==branch||data.email!=='custom-fixture@example.invalid'||data.expiresAt!==expectedExpiry){status=400;body={message:'Incorrect scope or expiry'};}
  else{granted=true;expiresAt=data.expiresAt;body={id:grantId};}
 }
 else if(pathname===root+'/custom-grants/'+grantId+'/revoke'){revoked=true;body={id:grantId};}
 else if(pathname===root+'/staff')body=[{identity_subject:subject,role:'owner',resource_type:'business',resource_id:business,email:'owner-fixture@example.invalid'}];
 else if(pathname.startsWith('business/onboarding/')&&pathname.endsWith('/workspace'))body={id:business,display_name:'Fixture business',status:'approved'};
 else if(pathname.endsWith('/branches'))body=[{id:branch,name:'Lagos',active:true,business_id:business}];
 else if(pathname.endsWith('/catalogue'))body=[];
 else if(pathname.endsWith('/finance'))body={payableMinor:'0',recoveryDebtMinor:'0',payments:[],batches:[]};
 else if(pathname.endsWith('/overview'))body={branches:1,catalogue_items:0,reservations:0,orders:0,fulfilled_order_total_minor:'0'};
 else if(pathname.endsWith('/unread-count'))body={data:{unread:0}};
 else if(pathname.endsWith('/kyc'))body={data:{status:'verified',documents:[]}};
 else if(pathname.endsWith('/media'))body={data:{items:[]}};
 else if(/\/(orders|reservations|availability|hours)$/.test(pathname))body=[];
 else{status=404;body={message:'Fixture route not found'};}
 res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));
});
await new Promise(resolve=>api.listen(port,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const owner=await browser.newPage({viewport:{width:390,height:844},ignoreHTTPSErrors:true});owner.setDefaultTimeout(20000);
 await owner.context().addCookies([{name:sessionCookie,value:'owner',url:origin}]);
 await owner.goto(origin+'/business/dashboard');
 const nav=owner.getByRole('navigation',{name:'Merchant navigation'});
 await nav.getByRole('button',{name:'Account',exact:true}).click();
 await owner.getByRole('button',{name:'Light mode',exact:true}).click();
 await owner.locator('.merchant-shell[data-theme="light"]').waitFor();
 await owner.getByRole('button',{name:/^Team/}).click();
 await owner.getByText('No custom roles yet.',{exact:true}).waitFor();
 await owner.getByRole('button',{name:'New role',exact:true}).click();
 const dialog=owner.locator('dialog[open]');
 await dialog.getByLabel('Name',{exact:true}).fill('Menu apprentice');
 await dialog.getByRole('checkbox',{name:'View orders and food pre-orders'}).check();
 await dialog.getByRole('button',{name:'Save changes',exact:true}).click();
 await owner.getByRole('button',{name:/Menu apprentice/}).waitFor();
 assert.deepEqual(requests.find(r=>r.pathname===root+'/custom-roles'&&r.method==='POST').input,{name:'Menu apprentice',permissions:['orders.read']});
 await owner.getByRole('button',{name:/Menu apprentice/}).click();
 await dialog.getByLabel('Name',{exact:true}).fill('Menu editor');
 await dialog.getByRole('checkbox',{name:'View orders and food pre-orders'}).uncheck();
 await dialog.getByRole('checkbox',{name:'Rename unpublished drafts'}).check();
 await dialog.getByRole('button',{name:'Save changes',exact:true}).click();
 await owner.getByRole('button',{name:/Menu editor/}).waitFor();
 assert.deepEqual(requests.find(r=>r.pathname===root+'/custom-roles/'+roleId&&r.method==='PATCH').input,{name:'Menu editor',permissions:['catalogue.manage'],version:1});
 // Verify both themes through the actual account appearance control.
 await nav.getByRole('button',{name:'Account',exact:true}).click();
 await owner.getByRole('button',{name:'Dark mode',exact:true}).click();
 await owner.locator('.merchant-shell[data-theme="dark"]').waitFor();
 await owner.getByRole('button',{name:/^Team/}).click();
 await owner.getByRole('button',{name:/Menu editor/}).click();
 await dialog.getByRole('button',{name:'Give access',exact:true}).click();
 await dialog.getByLabel('Business account email',{exact:true}).fill('custom-fixture@example.invalid');
 await dialog.getByRole('combobox',{name:'Branch',exact:true}).selectOption(branch);
 await dialog.getByLabel('Access ends',{exact:true}).fill(expiryText);
 await dialog.getByRole('button',{name:'Grant access',exact:true}).click();
 await owner.locator('.custom-team').getByText('custom-fixture@example.invalid',{exact:true}).first().waitFor();
 assert.deepEqual(requests.find(r=>r.pathname===root+'/custom-grants'&&r.method==='POST').input,{roleId,branchId:branch,email:'custom-fixture@example.invalid',expiresAt:expectedExpiry});
 const ownerWidth=await owner.evaluate(()=>({width:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));assert.equal(ownerWidth.width,ownerWidth.client);
 const page=await browser.newPage({viewport:{width:390,height:844},ignoreHTTPSErrors:true});page.setDefaultTimeout(20000);
 await page.context().addCookies([{name:sessionCookie,value:'custom',url:origin}]);
 await page.goto(origin+'/business/dashboard');
 await page.getByRole('heading',{name:'Assigned work'}).waitFor();
 await page.getByRole('button',{name:'Open',exact:true}).click();
 await page.getByRole('heading',{name:'Fresh menu'}).waitFor();
 assert.equal(await page.getByRole('navigation',{name:'Merchant navigation'}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Reservations',exact:true}).count(),0);
 await page.getByLabel('Name',{exact:true}).fill('New title');
 await page.getByRole('button',{name:'Save changes'}).click();
 await page.getByRole('heading',{name:'New title'}).waitFor();
 assert.deepEqual(requests.filter(r=>r.custom&&r.method==='PATCH').at(-1).input,{name:'New title'});
 for(const blocked of [root+'/finance',root+'/branches/'+other+'/custom-work/catalogue',path+'/bookings','business/onboarding/draft/current']){
  assert.equal(await page.evaluate(async p=>(await fetch('/api/platform/'+p)).status,blocked),403);
  assert.ok(!requests.some(r=>r.custom&&r.pathname===blocked));
 }
 const width=await page.evaluate(()=>({width:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));assert.equal(width.width,width.client);
 owner.on('dialog',d=>d.accept());
 await owner.locator('.custom-team').getByRole('button',{name:'Remove access',exact:true}).click();
 await owner.locator('.custom-team').getByRole('button',{name:'Remove access',exact:true}).waitFor({state:'hidden'});
 assert.equal(revoked,true);
 await page.getByText('No active custom role assignments.').waitFor({timeout:20000});
 assert.equal(await page.getByRole('button',{name:'Save changes'}).count(),0);
 console.log('PASS: owner Team UI create/edit CAS, grant branch+expiry, light/dark, revoke; restricted custom-only dashboard, allowed draft rename, prohibited areas inaccessible directly, mobile containment, revocation removes editor.');
}finally{await browser.close();await new Promise(resolve=>api.close(resolve));}
