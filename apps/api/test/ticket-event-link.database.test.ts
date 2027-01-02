import 'reflect-metadata';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {MarketplaceController} from '../src/customer/marketplace.controller';
import {Pool} from 'pg';
import {VersioningType,type INestApplication} from '@nestjs/common';
import {Test} from '@nestjs/testing';
import request from 'supertest';
import {assertDisposable} from '../../../packages/database/scripts/disposable-target';
import {applyMigrations} from '../../../packages/database/scripts/migrate';
import {grantM5Runtime} from '../../../packages/database/scripts/grant-m5-runtime';
import {ManagementService} from '../src/business/management.service';
import {MarketplaceService} from '../src/customer/marketplace.service';
import {BusinessService} from '../src/business/business.service';
import {AccessService} from '../src/auth/access.service';
import {IdentityGuard} from '../src/auth/identity.guard';
import {AccountGuard} from '../src/auth/account.guard';
import {IDENTITY_VERIFIER,type VerifiedIdentity} from '../src/auth/identity.types';
import {CustomerWriteGuard} from '../src/customer/customer-write.guard';
import {CustomerService} from '../src/customer/customer.service';
import {FinanceLedger} from '../src/payments/finance-ledger.service';
import {CommerceLifecycle} from '../src/payments/commerce-lifecycle.service';
import {MerchantTicketCommerceController,PublicTicketCommerceController} from '../src/payments/ticket-commerce.controller';
import {normalizeEventSlug} from '../src/payments/ticket-event-link';
import {DATABASE_POOL} from '../src/tokens';

test('Ticket event public links are globally unique, historical, published-only and branch authorized',async()=>{
 assert.match(process.env.FAJI_DISPOSABLE_DATABASE??'',/^fajify_m[35]_test_[a-z0-9_]+$/);
 assert.ok(process.env.FAJI_DATABASE_URL);assert.ok(process.env.FAJI_RUNTIME_DATABASE_URL);
 const au=new URL(process.env.FAJI_DATABASE_URL),ru=new URL(process.env.FAJI_RUNTIME_DATABASE_URL);
 assert.equal(au.host,ru.host);assert.equal(au.pathname,ru.pathname);assert.notEqual(au.username,ru.username);
 const admin=new Pool({connectionString:au.toString(),max:3}),runtime=new Pool({connectionString:ru.toString(),max:8});
 const suffix=randomUUID().replaceAll('-','').slice(0,12);
 const subjects={owner:'slug-owner-'+suffix,manager:'slug-manager-'+suffix,staff:'slug-staff-'+suffix,foreign:'slug-foreign-'+suffix,pending:'slug-pending-'+suffix,customer:'slug-customer-'+suffix};
 const identity=(subject:string):VerifiedIdentity=>({subject,issuer:'https://fixture.invalid',audience:['faji-api'],roles:[],accountType:subject===subjects.customer?'customer':'business',
  issuedAt:Math.floor(Date.now()/1000)-1,expiresAt:Math.floor(Date.now()/1000)+3600,sessionId:subject});
 const access=new AccessService(runtime),customers=new CustomerService(runtime),ledger=new FinanceLedger(runtime),commerce=new CommerceLifecycle(ledger,customers),merchant=new BusinessService(runtime,access);
 const fetchBefore=globalThis.fetch;
 let app:INestApplication|undefined;
 try{
  await assertDisposable(admin);await assertDisposable(runtime);await applyMigrations(admin);await grantM5Runtime(admin,ru.toString());
  globalThis.fetch=async()=>{throw new Error('Provider access forbidden in event link tests');};
  for(const subject of Object.values(subjects)){
   const type=subject===subjects.customer?'customer':'business';
   await admin.query("INSERT INTO auth_user(id,name,email,email_verified,account_type) VALUES($1,'Fixture',$2,true,$3)",[subject,subject+'@example.invalid',type]);
   await admin.query('INSERT INTO account_access(identity_subject,account_type,suspended) VALUES($1,$2,false) ON CONFLICT(identity_subject) DO UPDATE SET account_type=EXCLUDED.account_type,suspended=false',[subject,type]);
   await admin.query('INSERT INTO user_profiles(identity_subject,suspended) VALUES($1,false) ON CONFLICT(identity_subject) DO UPDATE SET suspended=false',[subject]);
  }
  const createBusiness=async(subject:string,approved=true)=>{
   const sql=approved?"INSERT INTO business_onboarding(applicant_subject,display_name,status,reviewer_subject,reviewed_at) VALUES($1,'Link fixture','approved','fixture-admin',now()) RETURNING id":"INSERT INTO business_onboarding(applicant_subject,display_name,status) VALUES($1,'Private link fixture','pending') RETURNING id";
   const business=(await admin.query<{id:string}>(sql,[subject])).rows[0].id;
   await admin.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role,active) VALUES($1,'business',$2,'owner',true)",[subject,business]);
   const branch=(await merchant.createBranch(subject,business,{name:'Ticket venue'})).id as string;
   return {business,branch,subject};
  };
  const first=await createBusiness(subjects.owner),other=await createBusiness(subjects.foreign),pending=await createBusiness(subjects.pending,false);
  const secondBranch=(await merchant.createBranch(subjects.owner,first.business,{name:'Other venue'})).id as string;
  await admin.query("INSERT INTO resource_memberships(identity_subject,resource_type,resource_id,role) VALUES($1,'business',$2,'manager'),($3,'business',$2,'staff'),($3,'branch',$4,'staff')",[subjects.manager,first.business,subjects.staff,first.branch]);
  const createEvent=async(venue:typeof first,name:string)=>{
   const event=(await merchant.createItem(venue.subject,venue.business,venue.branch,{kind:'event',name,priceMinor:100000,published:false})).id as string;
   await admin.query("INSERT INTO business_event_config(catalogue_id,business_id,branch_id,starts_at,ends_at,max_guests) VALUES($1,$2,$3,now()+interval '2 days',now()+interval '3 days',20)",[event,venue.business,venue.branch]);
   return event;
  };
  const a=await createEvent(first,'Pool Party'),b=await createEvent(other,'Rooftop party'),p=await createEvent(pending,'Private draft'),a2=await createEvent(first,'Other event'),branchEvent=await createEvent({...first,branch:secondBranch},'Cross-branch Event');
  const mod=await Test.createTestingModule({controllers:[MerchantTicketCommerceController,PublicTicketCommerceController,MarketplaceController],providers:[
   IdentityGuard,AccountGuard,CustomerWriteGuard,
   {provide:IDENTITY_VERIFIER,useValue:{verifyAccessToken:async(subject:string)=>Object.values(subjects).includes(subject)?identity(subject):null}},
   {provide:DATABASE_POOL,useValue:runtime},{provide:AccessService,useValue:access},
   {provide:CommerceLifecycle,useValue:commerce},{provide:MarketplaceService,useValue:new MarketplaceService(runtime,customers)},
  ]}).compile();
  const nest=mod.createNestApplication();app=nest;nest.setGlobalPrefix('api');nest.enableVersioning({type:VersioningType.URI});await nest.init();
  const http=request(nest.getHttpServer());
  const merchantPath=(venue:typeof first,event:string)=>'/api/v1/businesses/'+venue.business+'/branches/'+venue.branch+'/events/'+event+'/public-link';
  const publicPath=(slug:string)=>'/api/v1/discovery/events/by-slug/'+encodeURIComponent(slug);
  const read=(path:string,actor:string)=>http.get(path).set('Authorization','Bearer '+actor);
  const patch=(path:string,actor:string,slug:unknown)=>http.patch(path).set('Authorization','Bearer '+actor).send({slug});
  const firstPath=merchantPath(first,a),secondPath=merchantPath(other,b),pendingPath=merchantPath(pending,p),a2Path=merchantPath(first,a2);
  const slug='lagospoolparty-'+suffix,rename='lagos-pool-night-'+suffix,pendingSlug='private-'+suffix;
  await http.get(firstPath).expect(401);
  await http.patch(firstPath).send({slug}).expect(401);
  await read(firstPath,subjects.staff).expect(403);
  await patch(firstPath,subjects.foreign,slug).expect(403);
  await patch(firstPath,subjects.customer,slug).expect(403);
  await read(merchantPath({...first,branch:secondBranch},a),subjects.owner).expect(404);
  await read(merchantPath(first,b),subjects.owner).expect(404);
  assert.deepEqual((await read(firstPath,subjects.owner).expect(200)).body,{slug:null,url:null,published:false});
  for(const value of ['api','login','my-tickets','availability','ticket-classes','--bad','a--b','bad slug','bad/slug','bad_slug','ab','x'.repeat(65),'Kelvin'])await patch(firstPath,subjects.owner,value).expect(400);
  await http.patch(firstPath).set('Authorization','Bearer '+subjects.owner).send({slug,other:true}).expect(400);
  const saved=await patch(firstPath,subjects.manager,slug.toUpperCase()).expect(200);
  assert.equal(saved.headers['cache-control'],'no-store');
  assert.deepEqual(saved.body,{slug,url:'https://ticket.fajify.com/'+slug,published:false});
  await http.get(publicPath(slug)).expect(404);
  await patch(secondPath,subjects.foreign,slug).expect(409); // no details of original owner/event exposed
  const pendingSaved=await patch(pendingPath,subjects.pending,pendingSlug).expect(200);
  assert.equal(pendingSaved.body.published,false);
  await http.get(publicPath(pendingSlug)).expect(404);
  await read(pendingPath,subjects.manager).expect(403);
  await admin.query('UPDATE business_catalogue SET published=true WHERE id=$1',[a]);
  const management=new ManagementService(runtime,access);
  const marketplace=new MarketplaceService(runtime,customers);
  const eventTimes={startsAt:new Date(Date.now()+48*3600000).toISOString(),endsAt:new Date(Date.now()+72*3600000).toISOString(),maxGuests:20};
  await management.configureEvent(subjects.owner,first.business,first.branch,a,{...eventTimes,venueAddress:'Synthetic Pool Venue'});
  await management.configureEvent(subjects.owner,first.business,first.branch,a2,{...eventTimes,venueAddress:'Synthetic Rooftop Venue',venueLatitude:6.51,venueLongitude:3.4});
  await assert.rejects(management.configureEvent(subjects.owner,first.business,first.branch,a2,{...eventTimes,venueLatitude:6.51}),{status:400});
  await assert.rejects(management.configureEvent(subjects.foreign,first.business,first.branch,a2,{...eventTimes,venueAddress:'Wrong tenant'}));
  assert.equal((await marketplace.offering(a)).address,'Synthetic Pool Venue');
  assert.equal((await management.event(subjects.owner,first.business,first.branch,a2)).venue_address,'Synthetic Rooftop Venue');
  // Separate display-quality bytes, exact tenant, idempotent create, legacy compatibility and publication gate.
  const thumb=Buffer.from(readFileSync(resolve(__dirname,'../../ticket_web/test/fixtures/uploaded-event-jpeg.b64'),'utf8').trim(),'base64');
  const jpeg=(b:Buffer)=>'data:image/jpeg;base64,'+b.toString('base64');
  // Valid JPEG COM segment keeps the image valid while making the uploaded content distinct.
  const full=Buffer.concat([thumb.subarray(0,2),Buffer.from([255,254,0,5,72,68,33]),thumb.subarray(2)]);
  const menu={requestKey:randomUUID(),name:'Artwork fixture',description:'',category:'Events',photo:jpeg(thumb),eventArtwork:jpeg(full),priceMinor:100000,published:false,kind:'event'};
  const savedArtwork=await merchant.saveMenu(subjects.owner,first.business,first.branch,menu);
  const artworkId=savedArtwork.id as string,artworkPath='/api/v1/discovery/events/'+artworkId+'/artwork';
  assert.equal((await merchant.saveMenu(subjects.owner,first.business,first.branch,menu)).id,artworkId);
  await assert.rejects(merchant.saveMenu(subjects.owner,first.business,first.branch,{...menu,eventArtwork:jpeg(thumb)}),{status:409});
  await assert.rejects(merchant.saveMenu(subjects.foreign,first.business,first.branch,{...menu,id:artworkId}),{status:403});
  await http.get(artworkPath).expect(404);
  await management.configureEvent(subjects.owner,first.business,first.branch,artworkId,{...eventTimes,venueAddress:'Artwork venue'});
  await admin.query('UPDATE business_catalogue SET published=true WHERE id=$1',[artworkId]);
  const artworkResponse=await http.get(artworkPath).expect(200);
  assert.equal(artworkResponse.headers['content-type'],'image/jpeg');assert.equal(artworkResponse.headers['cache-control'],'no-store');
  assert.deepEqual(artworkResponse.body,full);
  const {eventArtwork:discardedArtwork,...legacyMenu}=menu;void discardedArtwork;
  await merchant.saveMenu(subjects.owner,first.business,first.branch,{...legacyMenu,id:artworkId,published:true});
  assert.deepEqual((await http.get(artworkPath).expect(200)).body,full,'legacy metadata edit retains HD');
  assert.equal((await marketplace.offering(artworkId)).media[0].url,jpeg(thumb),'catalogue JSON contains only the thumbnail');
  const copy={...legacyMenu,requestKey:randomUUID(),eventArtworkSourceId:artworkId};
  const duplicated=await merchant.saveMenu(subjects.owner,first.business,first.branch,copy);
  assert.deepEqual((await admin.query('SELECT image FROM ticket_event_artwork WHERE catalogue_id=$1',[duplicated.id])).rows[0].image,full);
  await assert.rejects(merchant.saveMenu(subjects.foreign,other.business,other.branch,{...copy,requestKey:randomUUID()}),{status:409});

  await merchant.saveMenu(subjects.owner,first.business,first.branch,{...legacyMenu,id:artworkId,published:true,eventArtwork:''});
  assert.deepEqual((await http.get(artworkPath).expect(200)).body,thumb,'legacy photo fallback remains available');
  await admin.query('UPDATE business_catalogue SET published=false WHERE id=$1',[artworkId]);await http.get(artworkPath).expect(404);
  console.log('PASS event artwork: separate binary, idempotency, draft denial and legacy fallback');
  const publicRead=await http.get(publicPath(slug.toUpperCase())).expect(200);
  assert.equal(publicRead.headers['cache-control'],'no-store');
  assert.deepEqual(publicRead.body,{slug,eventId:a,relatedEvents:[]});
  assert.equal((await read(firstPath,subjects.owner).expect(200)).body.published,true);
  const related='related-'+suffix,foreignLink='foreign-'+suffix,crossLink='cross-branch-'+suffix;
  await patch(a2Path,subjects.owner,related).expect(200);
  await patch(secondPath,subjects.foreign,foreignLink).expect(200);
  await patch(merchantPath({...first,branch:secondBranch},branchEvent),subjects.owner,crossLink).expect(200);
  await admin.query('UPDATE business_catalogue SET published=true WHERE id=ANY($1::uuid[])',[[a2,b,branchEvent]]);
  assert.deepEqual((await http.get(publicPath(slug)).expect(200)).body,{slug,eventId:a,relatedEvents:[{slug:related,eventId:a2}]});
  const otherVenue=await marketplace.offering(a2);assert.equal(otherVenue.address,'Synthetic Rooftop Venue');assert.equal(otherVenue.event?.venueLatitude,6.51);assert.equal(otherVenue.event?.venueLongitude,3.4);
  assert.equal((await customers.detail(a)).address,'Synthetic Pool Venue');
  await management.configureEvent(subjects.owner,first.business,first.branch,a2,{...eventTimes,venueLatitude:6.52,venueLongitude:3.41});
  const mapOnly=await marketplace.offering(a2);assert.equal(mapOnly.address,'6.52, 3.41');assert.equal(mapOnly.event?.venueLatitude,6.52);


  await admin.query('UPDATE business_catalogue SET published=false WHERE id=ANY($1::uuid[])',[[a2,b,branchEvent]]);

  const duplicateAudit=await admin.query("SELECT count(*)::int AS n FROM identity_security_events WHERE event_type='merchant_event_slug_updated' AND details=$1",[a]);
  assert.equal(duplicateAudit.rows[0].n,1);
  await patch(firstPath,subjects.owner,slug).expect(200); // idempotent existing slug
  assert.equal((await admin.query("SELECT count(*)::int AS n FROM identity_security_events WHERE event_type='merchant_event_slug_updated' AND details=$1",[a])).rows[0].n,1);
  const changed=await patch(firstPath,subjects.owner,rename).expect(200);
  assert.deepEqual(changed.body,{slug:rename,url:'https://ticket.fajify.com/'+rename,published:true});
  for(const alias of [slug,rename])assert.deepEqual((await http.get(publicPath(alias)).expect(200)).body,{slug:rename,eventId:a,relatedEvents:[]});
  await patch(secondPath,subjects.foreign,slug).expect(409);
  await patch(a2Path,subjects.owner,rename).expect(409);
  // Reuse of one's own old alias is permitted; it can never be transferred to another event.
  await patch(firstPath,subjects.owner,slug).expect(200);
  assert.deepEqual((await http.get(publicPath(rename)).expect(200)).body,{slug,eventId:a,relatedEvents:[]});
  await admin.query('UPDATE business_catalogue SET published=false WHERE id=$1',[a]);
  for(const alias of [slug,rename])await http.get(publicPath(alias)).expect(404);
  assert.equal((await read(firstPath,subjects.owner).expect(200)).body.published,false);
  await admin.query('UPDATE business_catalogue SET published=true WHERE id=$1',[a]);
  await admin.query('UPDATE business_branches SET active=false WHERE id=$1',[first.branch]);
  await http.get(publicPath(slug)).expect(404);
  await admin.query('UPDATE business_branches SET active=true WHERE id=$1',[first.branch]);
  await admin.query('UPDATE business_onboarding SET admin_suspended=true WHERE id=$1',[first.business]);
  await http.get(publicPath(slug)).expect(404);
  await admin.query('UPDATE business_onboarding SET admin_suspended=false WHERE id=$1',[first.business]);
  // Slug races across different authorized businesses: uniqueness is enforced by PostgreSQL.
  const race='race-'+suffix;
  const attempts=await Promise.all([patch(a2Path,subjects.owner,race),patch(secondPath,subjects.foreign,race.toUpperCase())]);
  assert.deepEqual(attempts.map(response=>response.status).sort(),[200,409]);
  assert.equal((await admin.query('SELECT count(*)::int AS n FROM ticket_event_slugs WHERE slug=$1',[race])).rows[0].n,1);
  await assert.rejects(runtime.query('DELETE FROM ticket_event_slugs WHERE slug=$1',[slug]),{code:'42501'});
  await assert.rejects(runtime.query('UPDATE ticket_event_slugs SET catalogue_id=$2 WHERE slug=$1',[slug,b]),{code:'42501'});
  await assert.rejects(runtime.query("INSERT INTO ticket_event_slugs(slug,catalogue_id,is_current) VALUES('admin',$1,false)",[a]),{code:'23514'});
  await assert.rejects(runtime.query("INSERT INTO ticket_event_slugs(slug,catalogue_id,is_current) VALUES('my-tickets',$1,false)",[a]),{code:'23514'});
  await assert.rejects(runtime.query("INSERT INTO ticket_event_slugs(slug,catalogue_id,is_current) VALUES('UPPER',$1,false)",[a]),{code:'23514'});
  // Failed history projection must not leave a new globally reserved alias.
  const marker='slug_audit_fail_'+suffix;
  await admin.query("CREATE FUNCTION "+marker+"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.business_id='"+first.business+"'::uuid AND NEW.action='event.updated' THEN RAISE EXCEPTION 'fixture rejected audit'; END IF; RETURN NEW; END $$");
  await admin.query('CREATE TRIGGER '+marker+' BEFORE INSERT ON merchant_activity FOR EACH ROW EXECUTE FUNCTION '+marker+'()');
  try{
   const rollback='rollback-'+suffix;
   await assert.rejects(commerce.setMerchantLink(identity(subjects.owner),first.business,first.branch,a,rollback),/fixture rejected audit/);
   assert.equal((await admin.query('SELECT count(*)::int AS n FROM ticket_event_slugs WHERE slug=$1',[rollback])).rows[0].n,0);
   assert.deepEqual((await http.get(publicPath(slug)).expect(200)).body,{slug,eventId:a,relatedEvents:[]});
  }finally{await admin.query('DROP TRIGGER '+marker+' ON merchant_activity; DROP FUNCTION '+marker+'()');}
  for(const bad of ['api','my-tickets','not-found','bad--slug','a/b','x'.repeat(65)])assert.throws(()=>normalizeEventSlug(bad,true),{status:404});
 }finally{globalThis.fetch=fetchBefore;if(app)await app.close();await runtime.end();await admin.end();}
});
