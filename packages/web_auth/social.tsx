/** Presentation only. No provider scripts, network requests or form submission. */
export function SocialOptions({register,business=false,translate=(message)=>message}:{register:boolean;business?:boolean;translate?:(message:string)=>string}){
 const label=translate(register?'Social sign-up':'Social sign-in');
 const comingSoon=translate('Coming soon');
 const unavailable=translate('coming soon');
 return <div className="faji-social" role="group" aria-label={`${label} ${unavailable}`}>
  <p>{business?translate("or continue with"):<>{label} · {comingSoon}</>}</p>
  <div>
   <button type="button" disabled aria-label={`Google, ${unavailable}`}>
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
     <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/>
     <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.05-3.71 1.05-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/>
     <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88Z"/>
     <path fill="#EA4335" d="M12 5.37c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.6 10.6 0 0 0 12 1a11 11 0 0 0-9.82 6.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37Z"/>
    </svg>Google
   </button>
   <button type="button" disabled aria-label={`Apple, ${unavailable}`}>
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
     <path d="M17.1 1c.1 1.4-.5 2.9-1.3 3.9-.9 1-2.2 1.8-3.6 1.7-.2-1.3.5-2.8 1.3-3.7A5.6 5.6 0 0 1 17.1 1ZM21 17.1c-.4 1.2-1 2.4-1.8 3.5-1 1.4-1.9 2.5-3.4 2.5-1.2 0-2.1-.8-3.6-.8s-2.5.8-3.7.8c-1.4 0-2.4-1.3-3.4-2.7C2.3 16.3 2 11.2 4.2 8.7a5.2 5.2 0 0 1 4.3-2.1c1.4 0 2.7.9 3.6.9.9 0 2.5-1.1 4.2-1a5.3 5.3 0 0 1 4.1 2.1c-3.6 2.2-3.1 7 .6 8.5Z"/>
    </svg>Apple
   </button>
  </div>
 </div>;
}
