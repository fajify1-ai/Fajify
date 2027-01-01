// Legacy links from the formerly combined experience only. Never proxy merchant traffic.
export const BUSINESS_ORIGIN='https://business.fajify.com';
export const BUSINESS_DASHBOARD_URL=BUSINESS_ORIGIN+'/business/dashboard';
export const BUSINESS_ACCOUNT_SECURITY_URL=BUSINESS_ORIGIN+'/business/account-security';
const routes=new Set(['','login','register','recover','reset-password','verify-email','onboarding','dashboard','verification','demo-payout','account-security','phone-login','phone-recovery','access-denied']);
const tokenRoutes=new Set(['reset-password','verify-email']);
export function legacyBusinessDestination(path:readonly string[], search:URLSearchParams):URL|null{
 const name=path.join('/');
 if(!routes.has(name))return null;
 const target=new URL('/business'+(name?'/'+name:''),BUSINESS_ORIGIN);
 if(tokenRoutes.has(name)){
  const tokens=search.getAll('token');
  if(tokens.length===1&&/^[A-Za-z0-9._~-]{1,512}$/.test(tokens[0]))target.searchParams.set('token',tokens[0]);
 }
 return target;
}
