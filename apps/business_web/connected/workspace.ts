import { useCallback, useEffect, useRef, useState } from 'react';
import { platform, PlatformError } from '@faji/web-ui/client';
import type { Identity, MerchantRow } from '@faji/web-ui/types';
import { mayKeepHomeSnapshot } from './homeRefreshPolicy';

export type Member = NonNullable<Identity['memberships']>[number];
export function accessible(identity: Identity) {
  const map = new Map<string, Member>();
  const rank = { owner: 3, manager: 2, staff: 1 };
  for (const member of identity.memberships ?? []) {
    if (
      member.resourceType !== 'business' ||
      (member.status !== 'approved' && member.role !== 'owner')
    )
      continue;
    const previous = map.get(member.resourceId);
    if (!previous || rank[member.role] > rank[previous.role])
      map.set(member.resourceId, member);
  }
  return [...map.values()];
}
export function locations(rows: MerchantRow[], id: string) {
  return rows.filter((row) => row.business_id === id && row.active === true);
}
export function valid(ids: string[], saved: string | null) {
  return saved && ids.includes(saved) ? saved : (ids[0] ?? '');
}
export function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Private browsing */
  }
}

// Scope both fresh and retained data synchronously. A result must never render under a new identity or URL.
export function useScoped<T>(path: string | null, version = 0, homeScope?: string) {
  const [attempt, setAttempt] = useState<{revision:number; background?:{path:string; scope:string; version:number}}>({revision:0});
  const pending = useRef(false);
  const reload = useCallback(() => setAttempt(value => ({revision:value.revision+1})), []);
  const refreshIfIdle = useCallback(() => {
    if (!path || pending.current) return;
    pending.current = true;
    setAttempt(value => ({revision:value.revision+1, background:homeScope?{path,scope:homeScope,version}:undefined}));
  }, [homeScope, path, version]);
  const [result, set] = useState<{
    path: string;
    homeScope?: string;
    data: T | null;
    error: string;
    errorStatus: number | null;
    stale: boolean;
  }>();
  useEffect(() => {
    let live = true;
    pending.current = !!path;
    // Drop the former scope rather than retaining it if the user returns before the new read settles.
    set(previous => previous?.path === path && previous.homeScope === homeScope ? previous : undefined);
    if (path) {
      const background = homeScope && attempt.background?.path === path &&
        attempt.background.scope === homeScope && attempt.background.version === version;
      platform<T>(path)
        .then((data) => {
          if (live) set({path,homeScope,data,error:'',errorStatus:null,stale:false});
        })
        .catch((error: unknown) => {
          if (!live) return;
          const errorStatus = error instanceof PlatformError ? error.status : null;
          const message = error instanceof Error ? error.message : 'Unable to load.';
          set(previous => {
            const keep = !!background && mayKeepHomeSnapshot(error) &&
              previous?.path === path && previous.homeScope === homeScope && previous.data !== null;
            return {path,homeScope,data:keep?previous.data:null,error:message,errorStatus,stale:keep};
          });
        })
        .finally(() => { if (live) pending.current = false; });
    }
    return () => {
      live = false;
      pending.current = false;
    };
  }, [path, attempt, version, homeScope]);
  const current = result?.path === path && result.homeScope === homeScope ? result : null;
  return {
    // A stale snapshot is display-only and only the Home view opts in. Workflow screens still see the real error.
    data: current?.stale ? null : current?.data ?? null,
    staleData: current?.stale ? current.data : null,
    error: current?.error ?? '',
    errorStatus: current?.errorStatus ?? null,
    loading: !!path && !current,
    reload,
    refreshIfIdle,
  };
}

export function useWorkspace(initial: Identity) {
  const [identity, setIdentity] = useState(initial);
  const [version, refresh] = useState(0);
  const key = 'fajify:business:' + initial.subject;
  const [preferred, setBusinessId] = useState('');
  const [choice, choose] = useState<{ business: string; id: string }>();
  const [light, setLight] = useState(false);
  const [ready, setReady] = useState(false);
  const [accessLost, setAccessLost] = useState(false);
  const invalidateAccess = useCallback(() => setAccessLost(true), []);
  useEffect(() => {
    setBusinessId(read(key) ?? '');
    const appearance=read(key + ':theme') === 'light'?'light':'dark';
    document.documentElement.dataset.merchant=appearance;
    save('fajify:merchant-theme',appearance);
    setLight(appearance==='light');
    setReady(true);
    let generation = 0;
    async function sync() {
      if (document.hidden) return;
      const current = ++generation;
      try {
        const next = await platform<Identity>('auth/me');
        if (current !== generation) return;
        if (next.subject !== initial.subject || ('accountType' in next && next.accountType !== 'business')) {
          invalidateAccess();
          location.reload();
          return;
        }
        setIdentity(next);
        refresh((n) => n + 1);
      } catch (error) {
        if (
          current === generation &&
          error instanceof PlatformError &&
          [401, 403].includes(error.status)
        ) {
          invalidateAccess();
          location.reload();
        }
      }
    }
    window.addEventListener('focus', sync);
    const timer = setInterval(sync, 60000);
    return () => {
      generation++;
      clearInterval(timer);
      window.removeEventListener('focus', sync);
    };
  }, [key, initial.subject, invalidateAccess]);
  const memberships = accessible(identity);
  const businessId = ready && !accessLost
    ? valid(
        memberships.map((m) => m.resourceId),
        preferred,
      )
    : '';
  const branches = useScoped<MerchantRow[]>(
    businessId ? 'businesses/' + businessId + '/branches' : null,
    version,
  );
  const available = locations(branches.data ?? [], businessId);
  const branchKey = key + ':branch:' + businessId;
  const selectedBranch = valid(
    available.map((b) => b.id),
    choice?.business === businessId ? choice.id : read(branchKey),
  );
  useEffect(() => {
    if (businessId) {
      save(key, businessId);
      setBusinessId(businessId);
    }
    if (selectedBranch) save(branchKey, selectedBranch);
  }, [key, branchKey, businessId, selectedBranch]);
  function theme(value: boolean) {
    document.documentElement.dataset.merchant=value?'light':'dark';
    save('fajify:merchant-theme',value?'light':'dark');
    setLight(value);
    save(key + ':theme', value ? 'light' : 'dark');
  }
  function setBranchId(id: string) {
    choose(id ? { business: businessId, id } : undefined);
  }
  return {
    ready,
    accessLost,
    invalidateAccess,
    identity,
    memberships,
    businessId,
    setBusinessId,
    branches,
    selectedBranch,
    available,
    setBranchId,
    version,
    light,
    theme,
  };
}
