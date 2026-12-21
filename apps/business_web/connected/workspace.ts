import { useCallback, useEffect, useRef, useState } from 'react';
import { platform, PlatformError } from '@faji/web-ui/client';
import type { Identity, MerchantRow } from '@faji/web-ui/types';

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

// Scope data synchronously. A previous response must never render under a new URL.
export function useScoped<T>(path: string | null, version = 0) {
  const [revision, setRevision] = useState(0);
  const pending = useRef(false);
  const reload = useCallback(() => setRevision((n) => n + 1), []);
  const refreshIfIdle = useCallback(() => {
    if (!path || pending.current) return;
    pending.current = true;
    reload();
  }, [path, reload]);
  const [result, set] = useState<{
    path: string;
    data: T | null;
    error: string;
  }>();
  useEffect(() => {
    let live = true;
    pending.current = !!path;
    if (path)
      platform<T>(path)
        .then((data) => {
          if (live) set({ path, data, error: '' });
        })
        .catch((error) => {
          if (live) set({ path, data: null, error: error.message });
        })
        .finally(() => { if (live) pending.current = false; });
    else set(undefined);
    return () => {
      live = false;
      pending.current = false;
    };
  }, [path, revision, version]);
  const current = result?.path === path ? result : null;
  return {
    data: current?.data ?? null,
    error: current?.error ?? '',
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
        if (next.subject !== initial.subject) {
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
        )
          location.reload();
      }
    }
    window.addEventListener('focus', sync);
    const timer = setInterval(sync, 60000);
    return () => {
      generation++;
      clearInterval(timer);
      window.removeEventListener('focus', sync);
    };
  }, [key, initial.subject]);
  const memberships = accessible(identity);
  const businessId = ready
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
