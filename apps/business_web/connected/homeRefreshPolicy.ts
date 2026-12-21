import { PlatformError } from '@faji/web-ui/client';

export const deniesWorkspaceAccess = (status: number | null) => status === 401 || status === 403 || status === 404;

export function mayKeepHomeSnapshot(error: unknown) {
  // A fetch network failure has no HTTP status. Other unknown/invalid responses fail closed.
  return error instanceof PlatformError
    ? [408, 429, 500, 502, 503, 504].includes(error.status)
    : error instanceof TypeError;
}

export function homeSnapshotView<T>(resource: {data:T|null;staleData:T|null;error:string;loading:boolean;reload:()=>void}) {
  return resource.staleData !== null ? {...resource,data:resource.staleData,error:''} : resource;
}
