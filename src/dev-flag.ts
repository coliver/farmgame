// Kept apart from the menu itself, so the page asks without loading it.
/** Is the dev menu wanted? `?dev` asks for it, and the browser remembers; `?dev=0` forgets. */
export function devWanted(search = location.search): boolean {
  const flag = new URLSearchParams(search).get('dev');
  try {
    if (flag === '0') localStorage.removeItem('yield.dev');
    else if (flag !== null) localStorage.setItem('yield.dev', '1');
    return flag !== '0' && (flag !== null || localStorage.getItem('yield.dev') === '1');
  } catch {
    return flag !== null && flag !== '0';
  }
}
