// Match the Business app's foreground cadence; coalesce focus and visibility.
const intervalMs = 30_000;
const foregroundGapMs = 5_000;

export function subscribeHomeRefresh(
  refresh: () => void,
  foreground: EventTarget,
  visibility: EventTarget & { readonly hidden: boolean },
  schedule: (callback: () => void, milliseconds: number) => () => void,
  now: () => number = Date.now,
) {
  let last = now();
  let active = true;
  const tick = () => {
    const time = now();
    if (!active || visibility.hidden || time - last < foregroundGapMs) return;
    last = time;
    refresh();
  };

  foreground.addEventListener('focus', tick);
  visibility.addEventListener('visibilitychange', tick);
  const stop = schedule(tick, intervalMs);
  return () => {
    active = false;
    stop();
    foreground.removeEventListener('focus', tick);
    visibility.removeEventListener('visibilitychange', tick);
  };
}
