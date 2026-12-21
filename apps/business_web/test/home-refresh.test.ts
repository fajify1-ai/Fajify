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
