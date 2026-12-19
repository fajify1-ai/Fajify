import {createSign} from 'node:crypto';

type Account = {project_id:string;client_email:string;private_key:string};
let cached:{email:string;token:string;until:number}|undefined;

export function configuredAccount():Account|undefined {
 const raw=process.env.FAJI_BUSINESS_FCM_SERVICE_ACCOUNT;
 if(!raw)return;
 try {
  const account=JSON.parse(raw) as Account;
  if(/^[a-z][a-z0-9-]{4,29}$/.test(account.project_id)&&account.client_email&&account.private_key)return account;
 }catch { /* No provider configured. Never log credentials. */ }
}

const encode=(value:unknown)=>Buffer.from(JSON.stringify(value)).toString('base64url');
let active:Promise<string>|undefined;
function bearer(account:Account){
 active??=authorize(account).finally(()=>{active=undefined;});
 return active;
}
async function authorize(account:Account) {
 const now=Math.floor(Date.now()/1000);
 if(cached&&cached.email===account.client_email&&cached.until>now+60)return cached.token;
 const url='https://oauth2.googleapis.com/token';
 const body=encode({alg:'RS256',typ:'JWT'})+'.'+encode({
  iss:account.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',
  aud:url,iat:now,exp:now+3600,
 });
 const assertion=body+'.'+createSign('RSA-SHA256').update(body).sign(account.private_key,'base64url');
 const response=await fetch(url,{method:'POST',signal:AbortSignal.timeout(8000),
  body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})});
 if(!response.ok)throw Error('FCM authorization failed');
 const data=await response.json() as {access_token:string;expires_in:number};
 if(!data.access_token)throw Error('Missing FCM authorization');
 cached={email:account.client_email,token:data.access_token,until:now+data.expires_in};
 return data.access_token;
}

export async function sendNotice(account:Account,token:string,installation:string) {
 const access=await bearer(account);
 const response=await fetch('https://fcm.googleapis.com/v1/projects/'+account.project_id+'/messages:send',{
  method:'POST',signal:AbortSignal.timeout(8000),
  headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},
  body:JSON.stringify({message:{token,data:{installation,kind:'merchant_inbox'},
    android:{priority:'high',ttl:'3600s',collapse_key:'merchant_inbox'}}}),
 });
 if(response.ok)return 'sent';
 if(response.status===401)cached=undefined;
 if(response.status===404){
  const body=await response.json() as {error?:{details?:{errorCode?:string}[]}};
  if(body.error?.details?.some(detail=>detail.errorCode==='UNREGISTERED'))return 'expired';
 }
 throw Error('FCM delivery failed');
}
