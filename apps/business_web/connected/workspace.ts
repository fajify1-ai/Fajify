import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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

// A login marker only affects the presentation choice. Authorization always comes
// from the validated identity and service-side resource guards.
export const BUSINESS_LOGIN_SELECTION = 'fajify:business:choose-on-login';
const PENDING_SELECTION = 'pending';
export function requireBusinessSelection() {
  try { sessionStorage.setItem(BUSINESS_LOGIN_SELECTION,'1'); } catch { /* Private browsing */ }
}
function readSession(key:string) { try { return sessionStorage.getItem(key); } catch { return null; } }
function saveSession(key:string,value:string) { try { sessionStorage.setItem(key,value); } catch { /* Private browsing */ } }
function clearSession(key:string) { try { sessionStorage.removeItem(key); } catch { /* Private browsing */ } }
export function businessSelection(ids:string[],saved:string|null,sessionChoice:string|null) {
  const previous=ids.includes(sessionChoice??'') ? sessionChoice! : ids.includes(saved??'') ? saved! : '';
  // Only a choice made in this session may skip the multi-workspace chooser.
  // A remembered business is a highlight, never consent to enter another dashboard.
  const required=ids.length>1&&!ids.includes(sessionChoice??'');
  return {required,current:previous,id:required?'':valid(ids,previous)};
}

// Scope both fresh and retained data synchronously. A result must never render under a new identity or URL.
export function recentlyLoaded(
  result: {path:string;homeScope?:string;receivedAt?:number}|undefined,
  path:string|null, scope:string|undefined, now:number,
) {
  return !!scope && result?.path===path && result.homeScope===scope &&
    result.receivedAt!==undefined && now-result.receivedAt>=0 && now-result.receivedAt<3000;
}

export function useScoped<T>(path: string | null, version = 0, homeScope?: string,
  read?: (url:string,signal:AbortSignal)=>Promise<T>) {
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
    receivedAt?: number;
  }>();
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    pending.current = !!path;
    // Drop the former scope rather than retaining it if the user returns before the new read settles.
    set(previous => previous?.path === path && previous.homeScope === homeScope ? previous : undefined);
    if (path) {
      const background = homeScope && attempt.background?.path === path &&
        attempt.background.scope === homeScope && attempt.background.version === version;
      (read?read(path,controller.signal):platform<T>(path,undefined,'GET',controller.signal))
        .then((data) => {
          if (live) set({path,homeScope,data,error:'',errorStatus:null,stale:false,receivedAt:performance.now()});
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
      controller.abort();
      pending.current = false;
    };
  }, [path, attempt, version, homeScope, read]);
  const current = result?.path === path && result.homeScope === homeScope ? result : null;
  return {
    // A stale snapshot is display-only and only the Home view opts in. Workflow screens still see the real error.
    data: current?.stale ? null : current?.data ?? null,
    staleData: current?.stale ? current.data : null,
    error: current?.error ?? '',
    errorStatus: current?.errorStatus ?? null,
    loading: !!path && !current,
    revision: attempt.revision,
    reload,
    refreshIfIdle,
    refreshOnNavigation: () => {
      if (!recentlyLoaded(result,path,homeScope,performance.now())) refreshIfIdle();
    },
  };
}

export function useWorkspace(initial: Identity) {
  const [identity, setIdentity] = useState(initial);
  const [version, refresh] = useState(0);
  const key = 'fajify:business:' + initial.subject;
  const [preferred, setPreferred] = useState('');
  const [sessionChoice,setSessionChoice]=useState<string|null>(null);
  const sessionKey=key+':session-business';
  const [choice, choose] = useState<{ business: string; id: string }>();
  const [light, setLight] = useState(false);
  const [ready, setReady] = useState(false);
  const [accessLost, setAccessLost] = useState(false);
  const invalidateAccess = useCallback(() => setAccessLost(true), []);
  useLayoutEffect(() => {
    setPreferred(read(key) ?? '');
    const freshLogin=readSession(BUSINESS_LOGIN_SELECTION)==='1';
    const restored=freshLogin?PENDING_SELECTION:readSession(sessionKey);
    if(freshLogin){saveSession(sessionKey,PENDING_SELECTION);clearSession(BUSINESS_LOGIN_SELECTION);}
    setSessionChoice(restored);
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
  }, [key, sessionKey, initial.subject, invalidateAccess]);
  const memberships = accessible(identity);
  const selection=businessSelection(memberships.map(m=>m.resourceId),preferred,sessionChoice);
  const selectionRequired=ready&&!accessLost&&selection.required;
  const businessId=ready&&!accessLost?selection.id:'';
  const allowed=useRef({memberships,accessLost});
  allowed.current={memberships,accessLost};
  const setBusinessId=useCallback((id:string)=>{
    if(!allowed.current.memberships.some(member=>member.resourceId===id)||allowed.current.accessLost)return;
    setPreferred(id);setSessionChoice(id);
    save(key,id);saveSession(sessionKey,id);
  },[key,sessionKey]);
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
      setPreferred(businessId);
      // Do not turn an automatic single-workspace entry into an explicit choice.
      // A later invitation or registration must open the selector.
      if (memberships.length === 1) {
        setSessionChoice(null);
        clearSession(sessionKey);
      } else {
        setSessionChoice(businessId);
        saveSession(sessionKey,businessId);
      }
    }
    if (selectedBranch) save(branchKey, selectedBranch);
  }, [key, sessionKey, branchKey, businessId, selectedBranch, memberships.length]);
  function theme(value: boolean) {
    document.documentElement.dataset.merchant=value?'light':'dark';
    save('fajify:merchant-theme',value?'light':'dark');
    setLight(value);
    save(key + ':theme', value ? 'light' : 'dark');
  }
  function setBranchId(id: string, forBusiness=businessId) {
    if(id&&!allowed.current.memberships.some(member=>member.resourceId===forBusiness))return;
    choose(id ? { business: forBusiness, id } : undefined);
  }
  return {
    ready,
    accessLost,
    invalidateAccess,
    identity,
    memberships,
    selectionRequired,
    previousBusinessId:selection.current,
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
