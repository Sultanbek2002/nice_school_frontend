// Remaining time comes from the server; device wall clocks may be inaccurate.
export type LiveTestClock = { ends_at: number; remaining_ms?: number; server_now?: number };
export function createLiveTestCountdown(clock: LiveTestClock, now = () => performance.now()) {
  const remaining = Number.isFinite(clock.remaining_ms) ? clock.remaining_ms!
    : Number.isFinite(clock.server_now) ? (clock.ends_at - clock.server_now!) * 1000
    : (clock.ends_at * 1000 - Date.now()); // compatibility with an older server
  const deadline = now() + Math.max(0, Number.isFinite(remaining) ? remaining : 0);
  return () => Math.max(0, Math.ceil((deadline - now()) / 1000));
}
