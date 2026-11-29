// @vitest-environment jsdom
// Starts the real entry point with a run already saved.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { newRun, type Game } from '../src/game';
import { loadGame, saveGame } from '../src/save';
import { mountPage, stubCanvas } from './dom';

afterAll(() => vi.unstubAllGlobals());

describe('resuming', () => {
  it('opens on the saved farm, keeps saving, and starts over only when confirmed', async () => {
    const before = newRun(5);
    before.phase = 'farm';
    before.money = 77;
    saveGame(before);

    mountPage();
    stubCanvas();
    vi.stubGlobal('requestAnimationFrame', () => 1);
    await import('../src/main');
    const game = (window as unknown as { __yield: { game: () => Game } }).__yield.game;
    const click = (act: string) => document.querySelector<HTMLElement>(`[data-act="${act}"]`)!.click();

    expect(game().money).toBe(77);
    expect(game().phase).toBe('farm');
    expect(document.querySelector('#toasts')!.textContent).toContain('Welcome back');

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit3' }));
    expect(loadGame()!.selected).toBe(2);

    click('restart');
    expect(document.querySelector('#overlay')!.textContent).toContain('Abandon this farm?');
    click('close');
    expect(game().money).toBe(77);

    click('restart');
    click('newRun');
    expect(game().phase).toBe('intro');
    expect(loadGame()).toMatchObject({ money: game().money, phase: 'intro' });
    expect(game().money).not.toBe(77);
  });
});
