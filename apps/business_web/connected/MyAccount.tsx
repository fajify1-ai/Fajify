import { authClient } from '@faji/web-auth/client';
import { SignOut } from '@faji/web-auth/form';

export function PersonalProfile() {
  const { data, isPending, error } = authClient.useSession();
  return (
    <section className="workspace-list">
      {isPending ? (
        'Loading…'
      ) : error || !data ? (
        'Profile unavailable'
      ) : (
        <article>
          <p>Name</p>
          {data.user.name}
          <p>Email</p>
          {data.user.email}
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
  return (
    <section className="workspace-list account-settings">
      <h2>PERSONAL SETTINGS</h2>
      <div className="account-group">
        <button aria-label="Personal profile" onClick={profile}>
          <Icon path="M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0" />
          Personal profile
        </button>
        <button aria-label="Identity verification" onClick={verify}>
          <Icon path="M12 2l9 4v6q0 6-9 10-9-4-9-10V6zM8 12l3 3 5-6" />
          Identity verification
        </button>
        <a
          aria-label="Account security"
          href={
            unified
              ? '/account-security?experience=business'
              : '/account-security'
          }
        >
          <Icon path="M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2" />
          Account security
        </a>
        <button aria-label="Help &amp; Support" onClick={support}>
          <Icon path="M3 13v-2a9 9 0 0 1 18 0v5a5 5 0 0 1-5 5h-4M3 11h4v7H5a2 2 0 0 1-2-2zm18 0h-4v7h2a2 2 0 0 0 2-2z"/>
          Help &amp; Support
        </button>
      </div>
      <h2 className="appearance-heading">APPEARANCE</h2>
      <div className="account-theme">
        App appearance
        <div>
          <button aria-pressed={!light} onClick={() => theme(false)}>
            <Icon path="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z" /> Dark mode
          </button>
          <button aria-pressed={light} onClick={() => theme(true)}>
            <Icon path="M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /> Light mode
          </button>
        </div>
      </div>
      <label className="workspace-row">
        <Icon path="M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-8 10 0 20 8-10 0-20" />
        Language
        <select aria-label="Language">
          <option>English</option>
        </select>
      </label>
      <div className="account-exit">
        <SignOut signInHref={unified ? '/business/login' : '/login'} />
      </div>
    </section>
  );
}
