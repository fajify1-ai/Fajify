import type {NextRequest} from 'next/server';
const paths=new Set(['login','register','onboarding','dashboard','verification','demo-payout','phone-login','phone-recovery','reset-password','account-security','access-denied']);
const tabs=new Set(['My account','Identity verification','Personal profile','Password and security','Business Management','Switch business','Select branch','Add branch','Home','Health','Reservations','Reservation setup','Orders','Menu','Events','Promo codes','Services','Settings','Finance','Location','Branches','Profile','Gallery','Staff','Hours','Packages','Reports','Notifications','Support','QR','Verification','Activity log','View my store','Payout account','ID and business check','Reviews']);
export const dynamic='force-dynamic';
export async function GET(request:NextRequest,{params}:{params:Promise<{legacy?:string[]}>}){
 const {legacy=[]}=await params;
 const headers={'cache-control':'no-store','referrer-policy':'no-referrer'};
 if(legacy.length>1 || (legacy.length===1&&!paths.has(legacy[0])))return new Response(null,{status:404,headers});
 const path=legacy[0]??'';
 const search=new URLSearchParams();
 const input=request.nextUrl.searchParams;
 if(path==='dashboard'&&input.getAll('tab').length===1&&tabs.has(input.get('tab')??''))search.set('tab',input.get('tab')!);
 if(path==='onboarding'&&input.getAll('entry').length===1&&input.get('entry')==='login')search.set('entry','login');
 return new Response(null,{status:307,headers:{...headers,location:'/'+path+(search.size?'?'+search.toString():'')}});
}
