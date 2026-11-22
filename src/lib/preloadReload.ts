// After a deploy, an open tab still points at the old page chunks, which no
// longer exist. Vite fires `vite:preloadError` when such a lazy import fails;
// reload once to pick up the new build. The timestamp in sessionStorage stops
// a reload loop if the chunk is still missing after the reload.

const RELOAD_KEY = "adoptimize-preload-reload";
export const RELOAD_GUARD_MS = 60 * 1000;

export function handlePreloadError(
  event: Event,
  reload: () => void = () => window.location.reload(),
  now: number = Date.now(),
): void {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY));
    if (last && now - last >= 0 && now - last < RELOAD_GUARD_MS) return;
    sessionStorage.setItem(RELOAD_KEY, String(now));
  } catch {
    // Without storage there is no loop guard, so let the error surface.
    return;
  }
  // Stop Vite from rethrowing the error; the reload replaces the page.
  event.preventDefault();
  reload();
}
