import {readFileSync,writeFileSync} from 'node:fs';
const source=new URL('../../api_contracts/openapi.json',import.meta.url);
const target=new URL('../routes.json',import.meta.url);
const {paths}=JSON.parse(readFileSync(source,'utf8'));
const rules=[];
const adminRoutes=new Set([
 'GET /api/v1/admin/finance/default-fees',
 'POST /api/v1/admin/finance/default-fees/{kind}',
 'GET /api/v1/admin/finance/business-policies',
 'POST /api/v1/admin/finance/businesses/{businessId}/policies',
 'GET /api/v1/admin/settings/maps',
 'POST /api/v1/admin/settings/maps',
 'GET /api/v1/admin/settings/providers',
 'POST /api/v1/admin/settings/providers/sms',
 'GET /api/v1/admin/settings/email',
 'POST /api/v1/admin/settings/email',
 'POST /api/v1/admin/settings/email/test',
 'POST /api/v1/admin/settings/email/activation',
 'GET /api/v1/admin/settings/firebase',
 'POST /api/v1/admin/settings/firebase',
 'POST /api/v1/admin/settings/firebase/test',
 'GET /api/v1/admin/waitlist',
 'GET /api/v1/admin/waitlist/business',
 'GET /api/v1/admin/governance/approvals',
 'GET /api/v1/admin/governance/approvals/history',
 'GET /api/v1/admin/governance/approvals/{id}',
 'GET /api/v1/auth/admin-session',
 'GET /api/v1/admin/governance/approvals/{id}/documents',
 'GET /api/v1/admin/governance/approvals/{id}/documents/{documentId}',
 'GET /api/v1/admin/governance/kyc',
 'GET /api/v1/admin/governance/kyc/history',
 'GET /api/v1/admin/governance/kyc/{subject}/documents',
 'GET /api/v1/admin/governance/kyc/{subject}/documents/{documentId}',
 'POST /api/v1/admin/governance/kyc/{subject}/review',
 'GET /api/v1/admin/governance/location-reviews',
 'POST /api/v1/admin/governance/location-reviews/{id}/decision',
 'POST /api/v1/business/onboarding/{id}/review',
 'GET /api/v1/admin/finance/simulations',
 'POST /api/v1/admin/finance/payments/{id}/simulation',
 'GET /api/v1/admin/operations/overview',
 'GET /api/v1/admin/operations/attention',
 'GET /api/v1/admin/operations/audit',
 'GET /api/v1/admin/access/manager',
 'GET /api/v1/admin/access/admins',
 'POST /api/v1/admin/access/grants',
 'POST /api/v1/admin/access/admins/{subject}/status',
 'POST /api/v1/admin/access/admins/{subject}/password-reset',
 'GET /api/v1/admin/access/staff-invitations',
 'POST /api/v1/admin/access/staff-invitations',
 'POST /api/v1/admin/access/staff-invitations/{id}/revoke',
 'GET /api/v1/admin/governance/reviews',
 'GET /api/v1/admin/governance/restrictions',
 'POST /api/v1/admin/governance/reviews/{id}/moderation',
 'POST /api/v1/admin/governance/branches/{id}/restriction',
 'POST /api/v1/admin/governance/catalogue/{id}/restriction',
 'GET /api/v1/admin/support/cases',
 'GET /api/v1/admin/support/cases/{id}',
 'POST /api/v1/admin/support/cases/{id}/assignment',
 'POST /api/v1/admin/support/cases/{id}/messages',
 'POST /api/v1/admin/support/cases/{id}/status',
 'GET /api/v1/admin/incidents',
 'POST /api/v1/admin/incidents',
 'POST /api/v1/admin/incidents/{id}/status',
 'GET /api/v1/admin/finance/summary',
 'GET /api/v1/admin/reports/overview',
 'GET /api/v1/admin/reports/businesses/{id}',
 'GET /api/v1/admin/integrations/consistency',
 'GET /api/v1/admin/monitoring/status',
 'POST /api/v1/admin/monitoring/check',
 'GET /api/v1/admin/monitoring/alerts',
 'POST /api/v1/admin/monitoring/alerts/{id}/acknowledgement',
 'GET /api/v1/admin/operations/command-audit',
 'GET /api/v1/admin/integrations/customers/{subject}/activity',
 'GET /api/v1/admin/directory/customers',
 'GET /api/v1/admin/directory/businesses',
 'GET /api/v1/admin/directory/businesses/{id}/activity',
 'GET /api/v1/admin/directory/businesses/{id}/suspension',
 'POST /api/v1/admin/directory/businesses/{id}/suspension',
]);
for(const [path,operations] of Object.entries(paths)){
 // Native clients register devices directly; the browser bridge deliberately does not proxy this route.
 if(path==='/api/v1/business/onboarding/account/notifications/device')continue;
 // Internal standalone Ticket payment ownership check; never proxy this directly to the browser.
 if(path==='/api/v1/customer/payments/{id}/ticket-scope')continue;
 // Ticket artwork is served only through its standalone bounded binary proxy.
 if(path==='/api/v1/discovery/events/{id}/artwork')continue;
 const rider=['/api/v1/customer/rides','/api/v1/customer/rides/quotes','/api/v1/customer/rides/{id}/cancellation','/api/v1/customer/rides/{id}/payment-intent'].includes(path);
 if(/ride|dispatch|delivery/.test(path)&&!rider)continue;
 for(const method of Object.keys(operations)){
  if(!['get','post','put','patch','delete'].includes(method))continue;
  let audience=adminRoutes.has(method.toUpperCase()+' '+path)?'admin':
   (path==='/api/v1/waitlist'||path==='/api/v1/waitlist/business')&&method==='post'?'customer':
   path.startsWith('/api/v1/discovery/')||path.startsWith('/api/v1/customer/')||path.startsWith('/api/v1/plans')?'customer':
   (path.startsWith('/api/v1/businesses/')||path.startsWith('/api/v1/business/onboarding'))&&!path.endsWith('/review')?'business':null;
  if(path==='/api/v1/mapping/web-load'&&method==='post')audience='all';
  if(path==='/api/v1/auth/me')audience='both';
  // Existing public read-only projections are used by the merchant's event and store previews.
  if(method==='get'&&['/api/v1/discovery/venues/{id}','/api/v1/discovery/venues/{id}/reviews','/api/v1/discovery/events/{id}/availability'].includes(path))audience='both';
  if(audience)rules.push({path:path.replace('/api/v1/',''),method:method.toUpperCase(),audience});
 }
}
const output=JSON.stringify(rules,null,2)+'\n';
if(process.argv.includes('--check')){if(readFileSync(target,'utf8')!==output)throw Error('Regenerate web bridge rules from current OpenAPI contracts.');}
else writeFileSync(target,output);
