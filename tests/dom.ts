// Shared jsdom helpers for the browser-facing tests.
import html from '../index.html?raw';

/** Mount the real index.html body, without its module script. */
export function mountPage() {
  const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));
  document.body.innerHTML = body.replace(/<script[\s\S]*?<\/script>/g, '');
}

/** jsdom has no canvas: record every draw call on a permissive fake context. */
export function stubCanvas() {
  const calls: string[] = [];
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, key: string) {
      if (key in target) return target[key];
      return () => { calls.push(key); return gradient; };
    },
    set(target, key: string, value) { target[key] = value; return true; },
  });
  HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  return calls;
}
