import {adminViews,type AdminView} from './types';

// Match the read scopes on the API endpoints that back each workspace.
const viewScopes:Record<Exclude<AdminView,'access'>,readonly string[]>={
 overview:[],
 applications:['governance.read'],
 'account-kyc':['governance.read'],
 locations:['governance.read'],
 payments:['finance.read'],
 waitlist:['waitlist.read'],
 'business-waitlist':['business_waitlist.read'],
 reviews:['governance.read'],
 restrictions:['governance.read'],
 support:['support.read'],
 incidents:['monitoring.read'],
 monitoring:['monitoring.read'],
 customers:['integrations.read'],
 businesses:['governance.read'],
 rides:['reports.read','finance.read'],
 reports:['reports.read','finance.read'],
 audit:['audit.read'],
 integrations:['integrations.read'],
 settings:['integrations.read']
};

export function availableAdminViews(scopes:readonly string[],canManageAdmins:boolean):ReadonlySet<AdminView>{
 return new Set(adminViews.filter(view=>view==='access'
  ?canManageAdmins
  :(view==='settings'&&canManageAdmins)||viewScopes[view].every(scope=>scopes.includes(scope))));
}
