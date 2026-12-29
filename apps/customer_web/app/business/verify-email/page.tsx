import DeferredDelivery from '../../../unified/DeferredDelivery';
import EmailAccountForm from '../../../unified/EmailAccountForm';
import {publicEmailEnabled} from '../../../unified/delivery-policy';
export const dynamic='force-dynamic';
export default function Page(){return publicEmailEnabled()?<EmailAccountForm mode="verify" business/>:<DeferredDelivery business/>;}
