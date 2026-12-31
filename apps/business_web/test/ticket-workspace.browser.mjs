// Synthetic same-origin fixture. Serve the unified web app at the matching origin
// with FAJI_API_URL pointing at this local fixture port; do not use production data.
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
const origin=process.env.TICKET_WORKSPACE_TEST_ORIGIN??'http://127.0.0.1:3191';
const apiPort=Number(process.env.TICKET_WORKSPACE_TEST_API_PORT??4191);
const ticket='11111111-1111-4111-8111-111111111111',restaurant='22222222-2222-4222-8222-222222222222';
const empty='33333333-3333-4333-8333-333333333333',mixed='44444444-4444-4444-8444-444444444444',rest='55555555-5555-4555-8555-555555555555';
const caller={subject:'fixture-owner',accountType:'business',roles:[],memberships:[ticket,restaurant].map(resourceId=>({resourceType:'business',resourceId,role:'owner',status:'approved'}))};
const requests=[];
const api=createServer((req,res)=>{
 const path=new URL(req.url,'http://127.0.0.1').pathname.replace(/^\/api\/v1\//,'');
 const business=path.includes(restaurant)?restaurant:ticket;
 const branch=(id,name)=>({id,business_id:business,name,active:true,address:'Lagos'});
 const product={id:'ordinary-item',name:'Fixture food',kind:'product',active:true,published:false,price_minor:'10000',currency:'NGN'};
 let body,status=200;
 requests.push(path);
 if(path==='auth/me')body=caller;
 else if(path.startsWith('business/onboarding/')&&path.endsWith('/workspace'))body={id:business,display_name:business===ticket?'New Ticket Organizer':'Legacy Restaurant',status:'approved',registration_kind:business===ticket?'tickets':null};
 else if(path.endsWith('/branches'))body=business===ticket?[branch(empty,'Empty branch'),branch(mixed,'Mixed branch')]:[branch(rest,'Restaurant branch')];
 else if(path.endsWith('/catalogue'))body=path.includes(empty)?[]:path.includes(mixed)?[{id:'fixture-event',kind:'event',active:true,published:false},product]:[product];
 else if(path.endsWith('/services'))body={listings:{}};
 else if(path.endsWith('/overview'))body={branches:1,orders:0,reservations:0,catalogue_items:0,fulfilled_order_total_minor:'0'};
 else if(path.endsWith('/finance'))body={payableMinor:'0',recoveryDebtMinor:'0',payments:[],batches:[]};
 else if(path.endsWith('/kyc'))body={data:{status:'verified',documents:[]}};
 else if(path.endsWith('/unread-count'))body={data:{unread:0}};
 else if(path.endsWith('/notifications')||path.endsWith('/support'))body={data:{items:[],nextOffset:null}};
 else if(path.endsWith('/availability')||path.endsWith('/reservations')||path.endsWith('/orders')||path.endsWith('/hours'))body=[];
 else if(path.endsWith('get-session'))body=null;
 else {status=404;body={message:'Fixture route unavailable'};}
 res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));
});
await new Promise(resolve=>api.listen(apiPort,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
try{
 const page=await browser.newPage({viewport:{width:390,height:900}});page.setDefaultTimeout(20000);
 await page.context().addCookies([{name:'better-auth.session_token',value:'fixture',url:origin}]);
 const button=name=>page.getByRole('button',{name,exact:true});
 const nav=()=>page.getByRole('navigation',{name:'Merchant navigation'});
 const waitMode=async(mode)=>{await page.locator('.merchant-shell[data-event-workspace="'+mode+'"]').waitFor();};
 await page.goto(origin+'/business/dashboard');
 await page.getByRole('button',{name:/New Ticket Organizer/}).click();
 await waitMode('true');
 await page.getByRole('button',{name:'Create event',exact:true}).waitFor();
 assert.equal(await nav().getByRole('button',{name:'Events',exact:true}).count(),1);
 assert.equal(await nav().getByRole('button',{name:'Reservations',exact:true}).count(),0);
 assert.ok(requests.some(path=>path.endsWith(empty+'/catalogue')));
 await page.reload();await waitMode('true');await page.getByRole('button',{name:'Create event',exact:true}).waitFor();
 // The branch-specific catalogue wins if an organizer also operates mixed listings.
 await page.getByRole('group',{name:'Select branch'}).getByRole('button',{name:'Mixed branch',exact:true}).click();
 await nav().getByRole('button',{name:'Reservations',exact:true}).waitFor();await waitMode('false');
 await page.getByRole('group',{name:'Select branch'}).getByRole('button',{name:'Empty branch',exact:true}).click();
 await waitMode('true');await page.getByRole('button',{name:'Create event',exact:true}).waitFor();
 await button('Switch business').click();
 await page.getByRole('button',{name:/Legacy Restaurant/}).click();
 await nav().getByRole('button',{name:'Reservations',exact:true}).waitFor();await waitMode('false');
 await button('Switch business').click();
 await page.getByRole('button',{name:/New Ticket Organizer/}).click();
 await waitMode('true');await page.getByRole('button',{name:'Create event',exact:true}).waitFor();
 await page.getByRole('button',{name:'Create event',exact:true}).click();
 await page.locator('[data-business-tab="Events"]').waitFor();
 console.log('PASS persisted ticket registration selects Events from first branch, reload, mixed branch, business switch, and existing Create event action.');
}finally{await browser.close();await new Promise(resolve=>api.close(resolve));}
