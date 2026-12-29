import { languages, useBusinessLanguage } from './businessLanguage';
import { authClient } from '@faji/web-auth/client';
import { SignOut } from '@faji/web-auth/form';

export function PersonalProfile({summary=false,role}:{summary?:boolean;role?:string}={}) {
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
          {summary?<><span className="v2-profile-avatar" aria-hidden="true">{(data.user.name||data.user.email).split(/\s+/).map(word=>word.charAt(0).toUpperCase()).slice(0,2).join('')}</span><div><strong>{data.user.name||data.user.email}</strong><p>{role?tr(role.charAt(0).toUpperCase()+role.slice(1))+' · ':''}{data.user.email}</p></div></>:<><p>{tr("Name")}</p>{data.user.name}<p>{tr("Email")}</p>{data.user.email}</>}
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
  profile,
  verify,
  support,
}: {
  light: boolean;
  theme: (value: boolean) => void;
  unified: boolean;
  profile: () => void;
  verify: () => void;
  support: () => void;
}) {
  const { code, choose, tr } = useBusinessLanguage();
  return (
    <section className="workspace-list account-settings">
      <h2>{tr('PERSONAL SETTINGS')}</h2>
      <div className="account-group">
        <button aria-label={tr('Personal profile')} onClick={profile}>
          <Icon path="M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0" />
          {tr('Personal profile')}
        </button>
        <button aria-label={tr('Identity verification')} onClick={verify}>
          <Icon path="M12 2l9 4v6q0 6-9 10-9-4-9-10V6zM8 12l3 3 5-6" />
          {tr('Identity verification')}
        </button>
        <a
          aria-label={tr('Account security')}
          href={
            unified
              ? '/account-security?experience=business'
              : '/account-security'
          }
        >
          <Icon path="M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2" />
          {tr('Account security')}
        </a>
        <button aria-label={tr('Help & Support')} onClick={support}>
          <Icon path="M3 13v-2a9 9 0 0 1 18 0v5a5 5 0 0 1-5 5h-4M3 11h4v7H5a2 2 0 0 1-2-2zm18 0h-4v7h2a2 2 0 0 0 2-2z"/>
          {tr('Help & Support')}
        </button>
      </div>
      <h2 className="appearance-heading">{tr('APPEARANCE')}</h2>
      <div className="account-theme">
        {tr('App appearance')}
        <div>
          <button aria-pressed={!light} onClick={() => theme(false)}>
            <Icon path="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z" /> {tr('Dark mode')}
          </button>
          <button aria-pressed={light} onClick={() => theme(true)}>
            <Icon path="M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /> {tr('Light mode')}
          </button>
        </div>
      </div>
      <label className="workspace-row">
        <Icon path="M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20" />
        {tr('Language')}
        <select aria-label={tr('Language')} value={code} onChange={event => choose(event.target.value)}>
          {Object.entries(languages).map(([value, name]) => <option key={value} value={value} lang={value}>{name}</option>)}
        </select>
      </label>
      <div className="account-exit">
        <SignOut signInHref={unified ? '/business/login' : '/login'} translate={tr} />
      </div>
    </section>
  );
}
