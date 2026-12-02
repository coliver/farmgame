import { describe, expect, it } from 'vitest';
import { BUILD, VERSION, versionText } from '../src/version';

describe('the version', () => {
  it('reads as v and the number, with the build when there is one', () => {
    expect(versionText()).toBe(BUILD === 'dev' ? `v${VERSION}` : `v${VERSION} · ${BUILD}`);
    expect(versionText()).toMatch(/^v\d+\.\d+\.\d+/);
  });
});
