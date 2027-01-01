/** Better Auth validates the callback before invoking the sender. Only its
 * authenticated-origin Business web callback gets the asynchronous neutral
 * acknowledgement. Relative/native callbacks keep their existing behavior. */
export function businessWebRecoveryCallback(url:string,baseURL:string,headers:Headers|undefined){
 if(headers?.get('x-faji-auth-audience')!=='business')return false;
 const origin=headers.get('origin');
 if(!origin)return false;
 try{
  const link=new URL(url,baseURL);
  const value=link.searchParams.get('callbackURL');
  if(!value)return false;
  const callback=new URL(value,baseURL);
  return ['http:','https:'].includes(callback.protocol)&&callback.origin===origin&&
    callback.pathname==='/business/recover'&&!callback.username&&!callback.password&&!callback.search&&!callback.hash;
 }catch{return false;}
}
