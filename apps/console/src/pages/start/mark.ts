// When this tab last sent the first call: only the time, so that a reload can say that one was sent
// while the meter does not have it yet. Whether a call was answered is said by the servers alone.
const KEY = 'odin.first-call';
/** After that the meter has a call, or it was never answered. */
const HOUR_MS = 3_600_000;

export function markSent() {
  try {
    window.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Without storage a reload only cannot say it.
  }
}

export function forgetSent() {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}

export function sentAt(): Date | undefined {
  try {
    const at = Number(window.sessionStorage.getItem(KEY) ?? NaN);
    const ago = Date.now() - at;
    return at > 0 && ago >= 0 && ago < HOUR_MS ? new Date(at) : undefined;
  } catch {
    return undefined;
  }
}
