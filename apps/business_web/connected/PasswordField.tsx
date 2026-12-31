'use client';
import {useId,useState} from 'react';
import {PasswordToggle} from '@faji/web-auth/visibility';

export function PasswordField({label,value,onChange,placeholder,confirmation=false,disabled=false}:{label:string;value:string;onChange:(value:string)=>void;placeholder?:string;confirmation?:boolean;disabled?:boolean}){
 const id=useId(),[visible,setVisible]=useState(false);
 return <div className="reg-field reg-auth-field reg-password-label"><label htmlFor={id}>{label}</label><div className="reg-password-field"><input id={id} name={confirmation?'confirmPassword':'password'} type={visible?'text':'password'} autoComplete="new-password" value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} required minLength={12} maxLength={128} disabled={disabled}/><PasswordToggle confirmation={confirmation} visible={visible} toggle={()=>setVisible(v=>!v)} className="reg-password-toggle"/></div></div>;
}
