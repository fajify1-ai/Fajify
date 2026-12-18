import type {Metadata} from 'next';
import StaffPasswordForm from '../StaffPasswordForm';

export const metadata:Metadata={title:'Reset staff password',referrer:'no-referrer',robots:{index:false,follow:false}};
export default function Page(){return <StaffPasswordForm mode="reset"/>;}
