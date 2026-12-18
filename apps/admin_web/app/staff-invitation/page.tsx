import type {Metadata} from 'next';
import StaffInvitationForm from './StaffInvitationForm';

export const metadata:Metadata={title:'Set up staff access | Fajify',referrer:'no-referrer',robots:{index:false,follow:false}};
export default function Page(){return <StaffInvitationForm/>;}
