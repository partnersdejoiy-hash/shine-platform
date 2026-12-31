/** Reloads Shine to get out of a stuck state, but never twice within a minute (so a real outage can't loop it). */
export function reloadOnce(reason: string): boolean {
  try {
    const last = Number(sessionStorage.getItem("shine-recover-at") || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem("shine-recover-at", String(Date.now()));
  } catch {
    /* private mode: still reload once */
  }
  console.warn("[SHINE] reloading to recover:", reason);
  window.location.reload();
  return true;
}

/** True while someone is typing something they'd lose on a reload (a message, a form). */
export function hasUnsavedTyping(): boolean {
  return [...document.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>("textarea, input[type=text], input:not([type])")].some(
    (el) => el.value.trim().length > 0 && el.offsetParent !== null,
  );
}
