'use client';
import {SignOut} from '@faji/web-auth/form';
import {useBusinessLanguage} from '../../connected/businessLanguage';

export default function Page(){
 const {tr}=useBusinessLanguage();
 return <main>
  <h1>{tr('Access unavailable')}</h1>
  <p>{tr('Your account cannot access this workspace. Contact support.')}</p>
  <SignOut translate={tr}/>
 </main>;
}
