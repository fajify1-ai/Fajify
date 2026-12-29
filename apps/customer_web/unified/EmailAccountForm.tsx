'use client';
import {AuthForm} from '@faji/web-auth/form';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
import {useBusinessLanguage} from '@faji/business-web/connected/businessLanguage';
export default function EmailAccountForm({mode,business=false}:{mode:'recover'|'reset'|'verify';business?:boolean}){
 const customer=useCustomerLanguage(),merchant=useBusinessLanguage();
 return <div className={`auth-design${business?' auth-design-business':''}`}><section className="auth-body"><AuthForm mode={mode} emailOnly accountBase={business?'/business':''} audience={business?'business':'customer'} translate={business?merchant.tr:customer.tr}/></section></div>;
}
