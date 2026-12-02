import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILD, VERSION, versionText } from '../src/version';

describe('the version', () => {
  it('reads as v and the number, with the build when there is one', () => {
    expect(versionText()).toBe(BUILD === 'dev' ? `v${VERSION}` : `v${VERSION} · ${BUILD}`);
    expect(versionText()).toMatch(/^v\d+\.\d+\.\d+/);
  });

  it('is a semantic version in package.json, and the GDD header carries the same one', () => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    expect(version).toMatch(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
    expect(readFileSync('GDD.md', 'utf8')).toContain(`Version ${version} ·`);
  });
});
