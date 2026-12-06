import 'server-only';
export function authConfiguration(){
 const raw=process.env.FAJI_API_URL, rawOrigin=process.env.FAJI_WEB_ORIGIN;
 if(!raw||!rawOrigin)throw Error('Authentication configuration unavailable');
 const api=new URL(raw),origin=new URL(rawOrigin);
 for(const url of [api,origin])if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||!['http:','https:'].includes(url.protocol))throw Error('Invalid authentication URL');
 if(process.env.NODE_ENV==='production'){
  if(origin.protocol!=='https:')throw Error('HTTPS web origin required');
  if(api.protocol!=='https:'&&process.env.FAJI_ALLOW_INTERNAL_HTTP!=='true')throw Error('HTTPS API required');
 }
 return {api,origin:origin.origin};
}
export function trustedUpstreamOrigin(requestOrigin:string|null,trustedOrigins:readonly string[],api:URL,origin:string,requestUrlOrigin:string){
 if(requestOrigin&&trustedOrigins.includes(requestOrigin))return requestOrigin;
 if(process.env.NODE_ENV!=='development'||process.env.FAJI_LOCAL_STAGING_PROXY!=='true'||api.origin!=='https://api.fajify.com'||origin!=='https://preview.fajify.com')return null;
 const localOrigin=process.env.FAJI_LOCAL_WEB_ORIGIN;
 if(!localOrigin)return null;
 try{
  const local=new URL(localOrigin);
  if(localOrigin!==local.origin||local.protocol!=='http:'||!['localhost','127.0.0.1'].includes(local.hostname)||local.port!=='3003')return null;
   const localRequestOrigins=[`http://localhost:${local.port}`,`http://127.0.0.1:${local.port}`];
   // Next dev can normalize the request URL host while preserving the browser's Origin header.
   return requestOrigin===local.origin&&localRequestOrigins.includes(requestUrlOrigin)&&trustedOrigins.includes(origin)?origin:null;
 }catch{return null;}
}
export function authCookies(value:string){return value.split(';').map(v=>v.trim()).filter(v=>/^(?:__Secure-|__Host-)?better-auth\.[a-zA-Z0-9_.-]+=/.test(v)).join('; ');}
