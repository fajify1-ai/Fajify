import {useRef} from 'react';

export type AdminPage<T>={items:T[];nextOffset:number|null};

// Concurrent forbidden reads can all require the same fresh session proof.
// Share only an in-flight check (never cache its result or privileged data).
let sessionCheck:Promise<Response|null>|null=null;
function checkAdminSession(){
 if(!sessionCheck){const pending=fetch('/api/platform/auth/admin-session',{credentials:'same-origin',cache:'no-store'}).catch(()=>null);sessionCheck=pending;void pending.then(()=>{if(sessionCheck===pending)sessionCheck=null});}
 return sessionCheck;
}
export async function adminRequest<T>(path:string,body?:unknown,signal?:AbortSignal):Promise<T>{
 const response=await fetch('/api/platform/'+path,{
  method:body===undefined?'GET':'POST',
  credentials:'same-origin',
  cache:'no-store',
  ...(body===undefined&&signal?{signal}:{}),
  headers:{'content-type':'application/json'},
  ...(body===undefined?{}:{body:JSON.stringify(body)})
 });
 if(body===undefined)signal?.throwIfAborted();
 let signedOut=response.status===401;
 if(response.status===403){
  const session=await checkAdminSession();
  if(body===undefined)signal?.throwIfAborted();
  signedOut=session?.status===401||session?.status===403;
 }
 if(signedOut){
  window.location.replace('/login');
  throw new Error('Your Admin session has ended. Sign in again.');
 }
 const text=await response.text();
 if(body===undefined)signal?.throwIfAborted();
 let result:unknown;
 try{result=text?JSON.parse(text):null;}catch{throw new Error('The administration service returned an invalid response.');}
 if(!response.ok){
  const message=result&&typeof result==='object'&&'message'in result&&typeof result.message==='string'?result.message:`Request failed (${response.status}).`;
  throw new Error(message);
 }
 return result as T;
}

export function useAdminCommand(){
 const keys=useRef(new Map<string,string>());
 return async function run<T>(path:string,payload:Record<string,unknown>):Promise<T>{
  const signature=path+JSON.stringify(payload);
  const requestKey=keys.current.get(signature)??crypto.randomUUID();
  keys.current.set(signature,requestKey);
  const result=await adminRequest<T>(path,{...payload,requestKey});
  keys.current.delete(signature);
  return result;
 };
}
