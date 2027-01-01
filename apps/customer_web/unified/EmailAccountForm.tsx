'use client';
import {AuthForm} from '@faji/web-auth/form';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
export default function EmailAccountForm({mode}:{mode:'recover'|'reset'|'verify'}){
 const customer=useCustomerLanguage();
 return <div className="auth-design"><section className="auth-body"><AuthForm mode={mode} emailOnly audience="customer" translate={customer.tr}/></section></div>;
}
