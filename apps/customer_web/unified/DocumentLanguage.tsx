'use client';
import {useEffect} from 'react';
import {useCustomerLanguage} from '../webapp/store/customerLanguage';
export default function DocumentLanguage(){
 const {locale}=useCustomerLanguage();
 useEffect(()=>{document.documentElement.lang=locale;},[locale]);
 return null;
}
