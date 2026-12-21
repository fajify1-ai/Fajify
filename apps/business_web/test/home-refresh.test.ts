import assert from 'node:assert/strict';
import { test } from 'node:test';
import { subscribeHomeRefresh } from '../connected/homeRefresh';

test('Home refreshes on a bounded tick and foreground return, but never while hidden or after leaving its scope', () => {
  const foreground = new EventTarget();
  const visibility = Object.assign(new EventTarget(), { hidden: false });
  let time = 0, calls = 0;
  let poll: (() => void) | undefined;
  const stop = subscribeHomeRefresh(
    () => calls++,
    foreground,
    visibility,
    (callback, milliseconds) => {
      assert.equal(milliseconds, 30_000);
      poll = callback;
      return () => { poll = undefined; };
    },
    () => time,
  );
  // Initial navigation already fetches the selected scope.
  foreground.dispatchEvent(new Event('focus'));
  assert.equal(calls, 0);
  time = 30_000;
  poll?.();
  assert.equal(calls, 1);
  visibility.hidden = true;
  time = 60_000;
  poll?.();
  foreground.dispatchEvent(new Event('focus'));
  assert.equal(calls, 1);
  visibility.hidden = false;
  visibility.dispatchEvent(new Event('visibilitychange'));
  foreground.dispatchEvent(new Event('focus'));
  poll?.();
  assert.equal(calls, 2, 'foreground and timer events must be coalesced');
  const oldPoll = poll;
  stop();
  time = 90_000;
  assert.equal(poll, undefined);
  foreground.dispatchEvent(new Event('focus'));
  visibility.dispatchEvent(new Event('visibilitychange'));
  assert.equal(calls, 2);
  oldPoll?.();
  assert.equal(calls, 2, "an already queued old-scope tick cannot refresh");
});

test('only temporary transport and service errors can keep verified Home data',async()=>{
  const {PlatformError}=await import('@faji/web-ui/client');
  const {deniesWorkspaceAccess,mayKeepHomeSnapshot,homeSnapshotView}=await import('../connected/homeRefreshPolicy');
  for(const status of [408,429,500,502,503,504])assert.equal(mayKeepHomeSnapshot(new PlatformError('temporary',status)),true);
  for(const status of [400,401,403,404,409,410,422])assert.equal(mayKeepHomeSnapshot(new PlatformError('not transient',status)),false);
  for(const status of [401,403,404])assert.equal(deniesWorkspaceAccess(status),true);
  assert.equal(mayKeepHomeSnapshot(new TypeError('Network unavailable')),true);
  assert.equal(mayKeepHomeSnapshot(new SyntaxError('Malformed response')),false);
  assert.equal(mayKeepHomeSnapshot(new Error('Unknown')),false);
  const resource={data:null,staleData:0,error:'Unreachable',loading:false,reload(){}};
  assert.equal(homeSnapshotView(resource).data,0,'verified zero is a value');
  assert.equal(homeSnapshotView(resource).error,'');
  assert.equal(resource.data,null,'workflow resource never gets a stale balance');
  const withoutVerified={...resource,staleData:null};
  assert.equal(homeSnapshotView(withoutVerified).error,'Unreachable');
});
