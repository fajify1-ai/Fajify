import type {Metadata} from 'next';
import LoginForm from './LoginForm';

export const metadata:Metadata={title:'Admin sign in | Fajify',description:'Secure sign in to the Fajify administration workspace.'};

export const dynamic='force-dynamic';
export default function Page(){return <LoginForm emailEnabled={process.env.FAJI_PUBLIC_EMAIL_ENABLED==='true'}/>;}
