// @vitest-environment jsdom
// The entry point on a touch screen: the touch layout switches on and the joystick attaches.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mountPage, stubCanvas } from './dom';

const attachStick = vi.fn();
vi.mock('../src/touch', () => ({ attachStick }));

let coarse = true;
const listeners: (() => void)[] = [];

beforeAll(async () => {
  mountPage();
  stubCanvas();
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('matchMedia', (q: string) => ({
    get matches() { return q === '(pointer: coarse)' ? coarse : false; },
    addEventListener: (_: string, cb: () => void) => listeners.push(cb),
  }));
  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: Promise.resolve() } });
  await import('../src/main');
  await vi.dynamicImportSettled();
});
afterAll(() => vi.unstubAllGlobals());

describe('touch start-up', () => {
  it('marks the page as touch and attaches the stick to its zone once', () => {
    expect(document.documentElement.classList.contains('touch')).toBe(true);
    expect(attachStick).toHaveBeenCalledTimes(1);
    expect(attachStick.mock.calls[0][0]).toBe(document.getElementById('stick-zone'));
  });

  it('follows the pointer when it changes, without attaching a second stick', async () => {
    coarse = false;
    listeners.forEach(l => l());
    expect(document.documentElement.classList.contains('touch')).toBe(false);
    coarse = true;
    listeners.forEach(l => l());
    await vi.dynamicImportSettled();
    expect(document.documentElement.classList.contains('touch')).toBe(true);
    expect(attachStick).toHaveBeenCalledTimes(1);
  });
});
