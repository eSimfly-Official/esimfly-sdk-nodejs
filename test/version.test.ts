import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SDK_VERSION } from '../src/index.js';

describe('SDK_VERSION', () => {
  it('matches package.json so the User-Agent reports the published version', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(SDK_VERSION).toBe(pkg.version);
  });
});
