import { languages, useBusinessLanguage } from './businessLanguage';
import { authClient } from '@faji/web-auth/client';
import { SignOut } from '@faji/web-auth/form';

export function PersonalProfile({summary=false,role,onOpen}:{summary?:boolean;role?:string;onOpen?:()=>void}={}) {
  const { tr } = useBusinessLanguage();
  const { data, isPending, error } = authClient.useSession();
  return (
    <section className="workspace-list">
      {isPending ? (
        tr('Loading…')
      ) : error || !data?.user ? (
        tr('Profile unavailable')
      ) : (
        <article className={summary?'v2-profile-summary':undefined}>
          {summary?<button className="v2-profile-open" onClick={onOpen} aria-label={tr('Personal profile')}><span className="v2-profile-avatar" aria-hidden="true">{(data.user.name||data.user.email).split(/\s+/).map(word=>word.charAt(0).toUpperCase()).slice(0,2).join('')}</span><div><strong>{data.user.name||data.user.email}</strong><p>{role?tr(role.charAt(0).toUpperCase()+role.slice(1))+' · ':''}{data.user.email}</p></div></button>:<><p>{tr("Name")}</p>{data.user.name}<p>{tr("Email")}</p>{data.user.email}</>}
        </article>
      )}
    </section>
  );
}

function Icon({ path }: { path: string }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

export function MyAccount({
  light,
  theme,
  unified,
  support,
  security,
  notifications,
  unread,
}: {
  light: boolean;
  theme: (value: boolean) => void;
  unified: boolean;
  support: () => void;
  security: () => void;
  notifications: () => void;
  unread: number|null|undefined;
}) {
  const { code, choose, tr } = useBusinessLanguage();
  return (
    <section className="workspace-list account-settings">
      <div className="account-group v2-reference-settings">
        <button onClick={notifications}><Icon path="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>{tr('Notifications')}<span className="v2-setting-tail">{unread?tr('{count} new',{count:unread}):''} ›</span></button>
        <button aria-label={tr('Password and security')} onClick={security}><Icon path="M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2" />{tr('Password and security')}<span className="v2-setting-tail">›</span></button>
        <label className="v2-setting-row">
          <Icon path="M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2q-8 10 0 20M12 2q8 10 0 20" />{tr('Language')}
          <select aria-label={tr('Language')} value={code} onChange={event => choose(event.target.value)}>{Object.entries(languages).map(([value, name]) => <option key={value} value={value} lang={value}>{name}</option>)}</select>
        </label>
        <div className="v2-setting-row"><Icon path="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>{tr('Appearance')}
          <div className="v2-appearance-toggle" role="group" aria-label={tr('App appearance')}><button aria-label={tr('Dark mode')} aria-pressed={!light} onClick={()=>theme(false)}>{tr('Dark')}</button><button aria-label={tr('Light mode')} aria-pressed={light} onClick={()=>theme(true)}>{tr('Light')}</button></div>
        </div>
        <button aria-label={tr('Help & Support')} onClick={support}><Icon path="M3 13v-2a9 9 0 0 1 18 0v5a5 5 0 0 1-5 5h-4M3 11h4v7H5a2 2 0 0 1-2-2zm18 0h-4v7h2a2 2 0 0 0 2-2z"/>{tr('Help & Support')}<span className="v2-setting-tail">›</span></button>
      </div>
      <div className="account-exit">
        <SignOut signInHref={unified ? '/business/login' : '/login'} translate={tr} />
      </div>
    </section>
  );
}
