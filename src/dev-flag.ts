// Kept apart from the menu itself, so the page asks without loading it.
/** Is the dev menu wanted? Only while `?dev` is in the address; nothing is remembered. */
export function devWanted(search = location.search): boolean {
  const flag = new URLSearchParams(search).get('dev');
  // An older build remembered the flag in the browser; forget it, so the menu stays away for good.
  try { localStorage.removeItem('yield.dev'); } catch { /* storage may be blocked */ }
  return flag !== null && flag !== '0';
}
