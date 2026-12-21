const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {mkdir,readFile}=require('node:fs/promises');
const path=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');

function localOrigin(value){
 const origin=new URL(value);
 assert.ok(['localhost','127.0.0.1'].includes(origin.hostname),'A disposable loopback service is required');
 return origin.origin;
}
function samplePdf(){
 const parts=['%PDF-1.4\n','%'+ ' '.repeat(1_600_000)+'\n'];
 const drawing='0.1 0.3 0.5 rg 15 15 90 90 re f';
 const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 120 120] /Contents 4 0 R >>',
  `<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`,
 ];
 const offsets=[];
 for(const [index,object] of objects.entries()){
  offsets.push(parts.join('').length);
  parts.push(`${index+1} 0 obj\n${object}\nendobj\n`);
 }
 const xref=parts.join('').length;
 parts.push('xref\n0 5\n0000000000 65535 f \n',...offsets.map(offset=>`${String(offset).padStart(10,'0')} 00000 n \n`),
  `trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
 return Buffer.from(parts.join(''));
}
async function platform(page,origin,route,status,method='GET',data){
 const response=await page.request.fetch(`${origin}/api/platform/${route}`,{
  method,headers:{origin,'content-type':'application/json'},data,
 });
 assert.equal(response.status(),status,`${method} ${route}`);
 const body=await response.json();
 return body.data??body;
}
async function main(){
 assert.equal(process.env.FAJI_UNIFIED_TEST_DISPOSABLE,'1');
 const web=localOrigin(process.env.FAJI_WEB_TEST_ORIGIN??'http://localhost:3000');
 const admin=localOrigin(process.env.FAJI_ADMIN_TEST_ORIGIN??'http://localhost:3002');
 const api=localOrigin(process.env.FAJI_API_TEST_ORIGIN??'http://localhost:3001');
 const out=process.env.FAJI_BROWSER_EVIDENCE_DIR;
 const adminEmail=process.env.FAJI_TEST_ADMIN_EMAIL;
 const adminPassword=process.env.FAJI_TEST_ADMIN_PASSWORD;
 assert.ok(out&&adminEmail&&adminPassword,'Provide a private disposable reviewer and evidence directory');
 await mkdir(out,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.FAJI_CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const customer=await browser.newPage({viewport:{width:390,height:900}});
  await customer.goto(web+'/register');
  await customer.getByLabel('Full name').fill('Synthetic Customer');
  const customerEmail=`review-customer-${randomUUID()}@example.test`;
  const customerPassword='Disposable-only-customer-54!';
  await customer.getByLabel('Email address').fill(customerEmail);
  await customer.getByLabel('Phone number').fill('+2348012345677');
  await customer.getByLabel('Password',{exact:true}).fill(customerPassword);
  await customer.getByLabel('Confirm password').fill('Different-disposable-password-12!');
  await customer.getByLabel(/I agree to the Fajify Terms/).check();
  await customer.getByRole('button',{name:'Create account',exact:true}).click();
  await customer.getByRole('alert').getByText('Passwords do not match.').waitFor();
  await customer.getByLabel('Confirm password').fill(customerPassword);
  await customer.getByRole('button',{name:'Create account',exact:true}).click();
  await customer.waitForURL('**/customer#home');
  assert.equal(await customer.getByRole('heading',{name:'Account created'}).count(),0);
  await customer.reload();
  await customer.waitForURL('**/customer#home');
  await customer.getByRole('searchbox',{name:'Search places and experiences'}).waitFor();
  await customer.screenshot({path:path.join(out,'customer-registration-dashboard.png'),fullPage:true});
  await customer.getByRole('button',{name:'Map',exact:true}).click();
  await customer.getByRole('button',{name:'Map',exact:true,pressed:true}).waitFor();
  await customer.screenshot({path:path.join(out,'customer-map-mobile.png')});
  await customer.getByRole('button',{name:'List',exact:true}).click();
  await customer.goto(web+'/business/dashboard');
  await customer.waitForURL('**/customer#home');
  const wrongExperience=await browser.newContext();
  assert.equal((await wrongExperience.request.post(web+'/api/auth/sign-in/email',{
   headers:{origin:web,'x-faji-auth-audience':'business'},data:{email:customerEmail,password:customerPassword},
  })).status(),401);
  await wrongExperience.close();

  const businessPage=await browser.newPage();
  const mappingRequests=[];
  businessPage.on('request',request=>{
   const url=new URL(request.url());
   if(['maps.googleapis.com','maps.gstatic.com','places.googleapis.com'].includes(url.hostname)||url.pathname.endsWith('/mapping/web-load')||url.pathname.endsWith('/location-search'))mappingRequests.push(url.pathname);
  });
  const reviewer=await browser.newPage({acceptDownloads:true});
  const fields={category:'restaurant',services:['reservations','ordering'],scale:'small',fullName:'Synthetic Review Contact',email:'synthetic-contact@example.test',phone:'+2348012345678',regNum:'SYNTH-2026-17',bizAddr:'12 Synthetic Street',city:'Lagos',lga:'Lekki',landmark:'Synthetic landmark',latitude:6.5244,longitude:3.3792};
  const name=`Synthetic Review Restaurant ${randomUUID().slice(0,8)}`;
  const email=`review-business-${randomUUID()}@example.test`;
  await businessPage.goto(web+'/business/register');
  await businessPage.getByLabel('Full name').fill(name);
  await businessPage.getByLabel('Email address').fill(email);
  await businessPage.getByLabel('Phone number').fill(fields.phone);
  for(const field of ['Password','Confirm password'])await businessPage.getByLabel(field,{exact:true}).fill('Disposable-only-browser-54!');
  await businessPage.getByLabel(/I agree to the Fajify Terms/).check();
  await businessPage.getByRole('button',{name:'Create account',exact:true}).click();
  await businessPage.waitForURL('**/business/onboarding');
  assert.equal(await businessPage.getByRole('heading',{name:'Account created'}).count(),0);
  await businessPage.reload();
  await businessPage.getByRole('heading',{name:'Set up your business'}).waitFor();
  await businessPage.screenshot({path:path.join(out,'business-registration-onboarding.png'),fullPage:true});

  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF9sAAAAASUVORK5CYII=','base64');
  await platform(businessPage,web,'business/onboarding/account/kyc/documents',200,'POST',{name:'synthetic-id.png',mime:'image/png',base64:png.toString('base64')});
  await platform(businessPage,web,'business/onboarding/draft/current',200,'PUT',{revision:0,step:7,businessName:name,fields:JSON.stringify(fields)});
  await businessPage.goto(web+'/business/dashboard#onboarding');
  const picker=businessPage.getByRole('region',{name:'Select business location'});
  await businessPage.route('**/api/platform/business/onboarding/location-search',async route=>{
   const input=route.request().postDataJSON();
   await route.fulfill({json:[{address:fields.bizAddr,city:fields.city,area:fields.lga,
    latitude:input.latitude??0,longitude:input.longitude??0}]});
  });
  await picker.getByRole('button',{name:'Use my current location'}).click();
  await picker.getByText(/Location access was denied or unavailable/).waitFor();
  assert.equal(await picker.getByLabel(/latitude|longitude/i).count(),0);
  await picker.getByLabel('Find my business').fill('Synthetic Street');
  await picker.getByRole('button',{name:'Search',exact:true}).click();
  await picker.getByRole('button',{name:fields.bizAddr,exact:true}).click();
  const savedCoordinates=(latitude,longitude)=>businessPage.waitForResponse(response=>{
   if(!response.url().endsWith('/api/platform/business/onboarding/draft/current')||response.request().method()!=='PUT'||!response.ok())return false;
   const point=JSON.parse(response.request().postDataJSON().fields);
   return point.latitude===latitude&&point.longitude===longitude;
  });
  const searchSaved=savedCoordinates(0,0);
  await picker.getByRole('button',{name:'Confirm business location'}).click();
  await searchSaved;
  const searchDraft=await platform(businessPage,web,'business/onboarding/draft/current',200);
  assert.equal(JSON.parse(searchDraft.data.fields).latitude,0);
  assert.equal(JSON.parse(searchDraft.data.fields).longitude,0);
  await businessPage.context().grantPermissions(['geolocation'],{origin:web});
  await businessPage.context().setGeolocation({latitude:fields.latitude,longitude:fields.longitude});
  await picker.getByRole('button',{name:'Use my current location'}).click();
  const autosave=savedCoordinates(fields.latitude,fields.longitude);
  await picker.getByRole('button',{name:'Confirm business location'}).click();
  await autosave;
  await picker.getByText('Business location confirmed.').waitFor();
  await businessPage.screenshot({path:path.join(out,'business-location-picker.png')});
  const draft=await platform(businessPage,web,'business/onboarding/draft/current',200);
  assert.equal(JSON.parse(draft.data.fields).latitude,fields.latitude);
  assert.equal(JSON.parse(draft.data.fields).longitude,fields.longitude);
  assert.ok(mappingRequests.every(path=>path.endsWith('/location-search')));
  await businessPage.goto(web+'/business/dashboard');
  const saved=await platform(businessPage,web,'business/onboarding/draft/current',200,'PUT',{revision:draft.revision,step:8,businessName:name,fields:JSON.stringify(fields)});
  const application=await platform(businessPage,web,'business/onboarding',201,'POST',{displayName:name,draftRevision:saved.revision});
  const evidence=`business/onboarding/${application.id}/verification-documents`;
  const pdf=samplePdf();
  assert.ok(pdf.toString('base64').length>2_000_000);
  const registration=await platform(businessPage,web,evidence,200,'POST',{name:'synthetic-registration.pdf',mime:'application/pdf',documentType:'business_registration',base64:pdf.toString('base64')});
  await platform(businessPage,web,evidence,200,'POST',{name:'synthetic-photo.png',mime:'image/png',documentType:'business_photo',base64:png.toString('base64')});
  await businessPage.reload();
  assert.equal((await platform(businessPage,web,evidence,200)).items.length,2);
  const bell=businessPage.getByRole('button',{name:'Notifications',exact:true});
  await bell.waitFor();
  assert.equal(await businessPage.getByRole('region',{name:'Business notifications'}).count(),0);
  await bell.click();
  const notifications=businessPage.getByRole('region',{name:'Business notifications'});
  await notifications.getByText('Business verification submitted successfully').waitFor();
  await notifications.getByText('Account identity: Under review').waitFor();
  const unreadBefore=(await platform(businessPage,web,'business/onboarding/account/notifications/unread-count',200)).unread;
  assert.ok(unreadBefore>=2);
  await businessPage.getByTestId('merchant-unread-count').filter({hasText:String(unreadBefore)}).waitFor();
  assert.equal(await notifications.getByText('No notifications yet.').count(),0);
  const submission=notifications.getByRole('article').filter({hasText:'Business verification submitted successfully'});
  await submission.getByRole('button',{name:'Mark as read',exact:true}).click();
  await submission.getByText('Read',{exact:true}).waitFor();
  await businessPage.getByTestId('merchant-unread-count').filter({hasText:String(unreadBefore-1)}).waitFor();
  await businessPage.reload();
  await businessPage.getByTestId('merchant-unread-count').filter({hasText:String(unreadBefore-1)}).waitFor();
  await bell.click();
  await submission.getByText('Read',{exact:true}).waitFor();
  assert.equal(await businessPage.locator('.merchant-shell').evaluate(element=>getComputedStyle(element).backgroundColor),'rgb(11, 11, 11)');
  assert.equal(await notifications.getByRole('article').first().evaluate(element=>getComputedStyle(element).backgroundColor),'rgb(25, 25, 25)');
  await businessPage.setViewportSize({width:390,height:900});
  await businessPage.screenshot({path:path.join(out,'business-notifications-mobile.png')});



  await reviewer.goto(admin+'/login');
  await reviewer.getByLabel('Work email').fill(adminEmail);
  await reviewer.getByLabel('Password',{exact:true}).fill(adminPassword);
  await reviewer.getByRole('button',{name:'Sign in securely'}).click();
  await reviewer.waitForURL('**/dashboard');
  await reviewer.getByRole('button',{name:'Switch to dark mode'}).click();
  const approval=`admin/governance/approvals/${application.id}`;
  const documentPath=`${approval}/documents/${registration.document.id}`;
  assert.equal((await fetch(`${api}/api/v1/${documentPath}`)).status,401);
  assert.equal((await businessPage.request.get(`${api}/api/v1/${documentPath}`)).status(),403);
  const review=`business/onboarding/${application.id}/review`;
  await platform(reviewer,admin,review,409,'POST',{decision:'approved'});

  await reviewer.getByRole('button',{name:'Business applications',exact:false}).first().click();
  await reviewer.getByRole('row').filter({hasText:name}).getByRole('button',{name:'Review',exact:true}).click();
  const dialog=reviewer.getByRole('dialog');
  await dialog.getByText(fields.regNum,{exact:true}).waitFor();
  await dialog.getByRole('heading',{name:'Submitted location'}).waitFor();
  await dialog.getByText(`${fields.latitude}, ${fields.longitude}`,{exact:true}).scrollIntoViewIfNeeded();
  await reviewer.screenshot({path:path.join(out,'admin-submitted-location.png')});
  assert.equal(await dialog.locator('pre').count(),0);
  assert.equal(await dialog.getByText('Governance review',{exact:true}).count(),0);
  assert.equal(await dialog.getByRole('button',{name:'Approve business'}).isEnabled(),false);
  const pdfRow=dialog.getByRole('article').filter({hasText:'synthetic-registration.pdf'});
  const photoRow=dialog.getByRole('article').filter({hasText:'synthetic-photo.png'});
  await pdfRow.getByRole('button',{name:'View document'}).click();
  await pdfRow.getByRole('img',{name:'Page 1 of synthetic-registration.pdf'}).waitFor();
  await photoRow.getByRole('button',{name:'View document'}).click();
  const image=photoRow.getByRole('img',{name:'synthetic-photo.png'});
  await image.waitFor();
  await reviewer.waitForFunction(()=>[...document.images].some(image=>image.alt==='synthetic-photo.png'&&image.naturalWidth>0));
  const download=reviewer.waitForEvent('download');
  await pdfRow.getByRole('button',{name:'Download',exact:true}).click();
  const file=await download;
  assert.equal(file.suggestedFilename(),'synthetic-registration.pdf');
  assert.deepEqual(await readFile(await file.path()),pdf);
  await pdfRow.getByRole('img',{name:'Page 1 of synthetic-registration.pdf'}).scrollIntoViewIfNeeded();
  await reviewer.screenshot({path:path.join(out,'admin-document-preview.png')});
  await pdfRow.getByRole('button',{name:'Close preview'}).click();
  await photoRow.getByRole('button',{name:'Close preview'}).click();
  for(const width of [390,768,1440]){
   await reviewer.setViewportSize({width,height:900});
   await dialog.getByRole('region',{name:'Application details'}).evaluate(node=>{node.scrollTop=0;});
   assert.equal(await dialog.evaluate(node=>node.scrollWidth>node.clientWidth+1),false);
   await reviewer.screenshot({path:path.join(out,`admin-business-review-${width}.png`)});
  }
  await dialog.getByRole('button',{name:'Request corrections',exact:true}).click();
  const decision=reviewer.getByRole('dialog',{name:'Request corrections for this application?'});
  const reason='Confirm the main contact before resubmitting.';
  await decision.getByLabel('Corrections required').fill(reason);
  await decision.getByRole('checkbox').check();
  await decision.getByRole('button',{name:'Confirm rejection'}).click();
  await decision.waitFor({state:'hidden'});
  const rejected=await platform(businessPage,web,'business/onboarding/applications/mine',200);
  assert.equal(rejected.items.find(item=>item.id===application.id).review_reason,reason);
  const account=(await platform(reviewer,admin,'admin/governance/kyc',200)).items.find(item=>item.email===email).subject;
  await platform(reviewer,admin,`admin/governance/kyc/${account}/review`,200,'POST',{decision:'verified',requestKey:randomUUID()});
  const correction=`business/onboarding/${application.id}/correction-draft`;
  await platform(businessPage,web,'business/onboarding/draft/current',200,'PUT',{revision:saved.revision,step:1,businessName:'Separate unfinished business',fields:'{}'});
  const original=await platform(businessPage,web,correction,200);
  assert.equal(original.data.businessName,name);
  await platform(businessPage,web,correction,200,'PUT',{
   ...original.data,revision:original.revision,fields:JSON.stringify({...fields,fullName:'Corrected Synthetic Contact'}),
  });
  await businessPage.goto(web+`/business/dashboard#onboarding/${application.id}`);
  await businessPage.reload();
  await businessPage.getByText(/Corrected Synthetic Contact/).waitFor();
  assert.equal(await businessPage.locator('.preview-notice').count(),0);
  assert.equal(await businessPage.getByText('Draft saved.',{exact:true}).count(),0);
  assert.equal(await businessPage.getByText('Separate unfinished business',{exact:true}).count(),0);
  const resubmitted=businessPage.waitForResponse(response=>response.url().endsWith(`/${application.id}/resubmit`));
  await businessPage.getByRole('button',{name:'Submit Application',exact:true}).click();
  assert.equal((await resubmitted).status(),201);
  assert.equal((await platform(businessPage,web,evidence,200)).items.length,2);
  await reviewer.getByRole('button',{name:'Refresh',exact:true}).click();
  await reviewer.getByRole('row').filter({hasText:name}).getByRole('button',{name:'Review',exact:true}).click();
  await reviewer.getByRole('dialog').getByText('Corrected Synthetic Contact',{exact:true}).waitFor();
  await reviewer.getByRole('button',{name:'Approve business',exact:true}).click();
  const approvalDecision=reviewer.getByRole('dialog',{name:'Approve this business?'});
  await approvalDecision.getByRole('checkbox').check();
  await approvalDecision.getByRole('button',{name:'Confirm approval'}).click();
  await approvalDecision.waitFor({state:'hidden'});
  const approved=await platform(businessPage,web,'business/onboarding/applications/mine',200);
  assert.equal(approved.items.find(item=>item.id===application.id).status,'approved');
  const branches=await platform(businessPage,web,`businesses/${application.id}/branches`,200);
  const branch=branches.find(item=>item.name===name);
  assert.ok(branch);
  const locationPath=`businesses/${application.id}/branches/${branch.id}/location`;
  await businessPage.goto(web+'/business/dashboard');
  await businessPage.getByRole('button',{name:'Settings',exact:true}).click();
  await businessPage.getByRole('button',{name:'Location & Contact',exact:true}).click();
  await businessPage.getByRole('heading',{name:'Branch location'}).waitFor();
  const replacement='15 Synthetic Street';
  await businessPage.getByLabel('Address',{exact:true}).fill(replacement);
  const submittedLocation=businessPage.waitForResponse(response=>response.url().includes('/location/')&&response.url().endsWith('/submit'));
  await businessPage.getByRole('button',{name:'Submit for review'}).click();
  assert.equal((await submittedLocation).status(),201);
  const pendingLocation=await platform(businessPage,web,locationPath,200);
  assert.equal(pendingLocation.approved.address,fields.bizAddr);
  assert.equal(pendingLocation.proposal.proposed.address,replacement);
  await reviewer.getByRole('button',{name:'Refresh location reviews',exact:true}).click();
  await reviewer.getByRole('button',{name:`Review ${name}`,exact:true}).click();
  await reviewer.getByRole('heading',{name:'Current location',exact:true}).waitFor();
  await reviewer.getByRole('heading',{name:'Proposed location',exact:true}).scrollIntoViewIfNeeded();
  await reviewer.screenshot({path:path.join(out,'admin-branch-location-review.png')});
  await reviewer.getByLabel('Decision reason').fill('Synthetic branch location verified.');
  const approveLocation=async()=>{
   const decision=reviewer.waitForResponse(response=>response.url().endsWith('/location-reviews/'+pendingLocation.proposal.id+'/decision'));
   await reviewer.getByRole('button',{name:'Approve location'}).click();
   return (await decision).status();
  };
  let locationStatus=await approveLocation();
  if(locationStatus===429){
   await delay(61_000);
   locationStatus=await approveLocation();
  }
  assert.equal(locationStatus,201);
  assert.equal((await platform(businessPage,web,locationPath,200)).approved.address,replacement);
  console.log('PASS browser registration, verified session refresh, large private PDF retrieval, canvas PDF and image previews, original download, ineligible approval, responsive Admin review, rejection, KYC, resubmission, approval, and reviewed branch location changes');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
