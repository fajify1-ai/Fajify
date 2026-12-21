import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createLanguagePreference,fillMessage,languagePreferences} from '@faji/web-ui/language';
import account from '../webapp/locales/accountTranslations';
import discovery from '../webapp/locales/discoveryTranslations';
import shell from '../webapp/locales/shellTranslations';
import transactions from '../webapp/locales/transactionTranslations';

test('stores Customer and Business languages independently, reacts to changes and rejects invalid codes',()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'window');
 const values=new Map<string,string>();
 const target=new EventTarget();
 const mock=Object.assign(target,{localStorage:{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value)}});
 Object.defineProperty(globalThis,'window',{value:mock,configurable:true});
 try{
  const customer=createLanguagePreference(['en','yo','fr'] as const,languagePreferences.customer);
  const merchant=createLanguagePreference(['en','yo'] as const,languagePreferences.business);
  const changed:string[]=[];
  const dispose=customer.subscribe(()=>changed.push(customer.current()));
  assert.equal(customer.current(),'en');
  customer.choose('fr');
  assert.deepEqual(changed,['fr']);
  assert.equal(merchant.current(),'en');
  merchant.choose('fr');
  assert.equal(merchant.current(),'en');
  merchant.choose('yo');
  assert.equal(merchant.current(),'yo');
  assert.equal(customer.current(),'fr');
  const reload=createLanguagePreference(['en','yo','fr'] as const,languagePreferences.customer);
  assert.equal(reload.current(),'fr');
  values.set(languagePreferences.customer.key,'yo');
  const event=Object.assign(new Event('storage'),{key:languagePreferences.customer.key});
  target.dispatchEvent(event);
  assert.deepEqual(changed,['fr','yo']);
  dispose();
 }finally{
  if(original)Object.defineProperty(globalThis,'window',original);
  else Reflect.deleteProperty(globalThis,'window');
 }
});
test('all Customer translation rows cover five locales and preserve interpolation keys',()=>{
 for(const dictionary of [account,discovery,shell,transactions])for(const [key,variants] of Object.entries(dictionary)){
  assert.equal(variants.length,5,key);
  const placeholders=(s:string)=>[...new Set(s.match(/\{[a-zA-Z][a-zA-Z0-9_]*\}/g)??[])].sort();
  for(const variant of variants){
   assert.ok(variant.trim().length,key);
   assert.deepEqual(placeholders(variant),placeholders(key),key);
  }
 }
 assert.equal(fillMessage('Hello {name}, {count}',{name:'Ada {count}',count:2}),'Hello Ada {count}, 2');
});
