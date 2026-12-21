'use client';

type Props = {
  visible: boolean;
  toggle: () => void;
  confirmation?: boolean;
  className?: string;
  translate?: (message: string) => string;
};

export function PasswordToggle({visible,toggle,confirmation,className,translate=(message)=>message}:Props){
  const label=confirmation
    ? visible?'Hide confirmation password':'Show confirmation password'
    : visible?'Hide password':'Show password';
  return (
    <button type="button" className={className} onClick={toggle}
      aria-label={translate(label)}
      style={{display:'inline-flex',alignItems:'center',justifyContent:'center',flex:'none',
        width:44,height:44,padding:0,margin:0,background:'transparent',border:0,cursor:'pointer'}}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {visible ? <path d="M3 3l18 18M9.5 5.3A11 11 0 0 1 12 5c6.5 0 10 7 10 7a20 20 0 0 1-3 4M6.5 6.5A19 19 0 0 0 2 12s3.5 7 10 7a11 11 0 0 0 5.5-1.5M10 10a3 3 0 0 0 4 4"/> :
          <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></>}
      </svg>
    </button>
  );
}
