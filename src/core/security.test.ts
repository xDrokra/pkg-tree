import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadRegistryConfig, parseNpmrc, RegistryConfig } from './npmrc.js';
import { isValidSpec } from './pm.js';
import { isRegistryRange } from './project.js';

const config = (text: string, env = {}) => new RegistryConfig(parseNpmrc(text, env));

describe('private registries', () => {
  it('send scoped packages only to their own registry', () => {
    const c = config('@acme:registry = "https://npm.acme.dev/repo/"');
    expect(c.registryFor('@acme/x')).toBe('https://npm.acme.dev/repo');
    expect(c.registryFor('@other/x')).toBe('https://registry.npmjs.org');
    expect(c.registryFor('lodash')).toBe('https://registry.npmjs.org');
  });

  it('use credentials only under the URL they belong to', () => {
    const c = config('//npm.acme.dev/repo/:_authToken=${TOKEN}', { TOKEN: 'secret' });
    expect(c.authFor('https://npm.acme.dev/repo/sub')).toBe('Bearer secret');
    expect(c.authFor('https://npm.acme.dev/repository')).toBeUndefined();
    expect(c.authFor('https://registry.npmjs.org')).toBeUndefined();
  });

  describe('configuration files', () => {
    let root: string;
    const env = () => ({ npm_config_userconfig: join(root, 'user'), npm_config_globalconfig: join(root, 'global') });
    beforeEach(() => {
      root = mkdtempSync(join(tmpdir(), 'pkg-tree-'));
      mkdirSync(join(root, 'packages/app'), { recursive: true });
    });
    afterEach(() => rmSync(root, { recursive: true }));

    it('are read from the environment too', () => {
      const c = loadRegistryConfig(root, {
        ...env(),
        'npm_config_@acme:registry': 'https://npm.acme.dev',
        'npm_config_//npm.acme.dev/:_authToken': 'secret',
      });
      expect(c.registryFor('@acme/x')).toBe('https://npm.acme.dev');
      expect(c.authFor('https://npm.acme.dev/@acme%2fx')).toBe('Bearer secret');
    });

    it('are read from the workspace root, but not from an unrelated parent folder', () => {
      writeFileSync(join(root, '.npmrc'), 'registry=https://root.dev');
      const app = join(root, 'packages/app');
      expect(loadRegistryConfig(app, env()).defaultRegistry).toBe('https://registry.npmjs.org');
      writeFileSync(join(root, 'package.json'), '{ "workspaces": ["packages/*"] }');
      expect(loadRegistryConfig(app, env()).defaultRegistry).toBe('https://root.dev');
    });
  });
});

describe('dependencies not from the registry are never looked up there', () => {
  it.each(['workspace:*', 'file:../x', 'git+ssh://git@h/x.git', 'git@github.com:org/x.git', 'user/repo', '~/x', '/x', 'npm:other@1', 'https://h/x.tgz'])(
    '%s',
    (range) => expect(isRegistryRange(range)).toBe(false),
  );
  it.each(['^1.0.0', '*', 'latest', '>=1 <2 || 3.x', 'catalog:'])('but %s is', (range) => expect(isRegistryRange(range)).toBe(true));
});

describe('package names passed to the package manager', () => {
  it.each(['lodash', '@types/node', 'react@^18.2.0', 'x@next'])('accept %s', (name) => expect(isValidSpec(name)).toBe(true));
  it.each(['', '-g', '--prefix=/', 'a b', 'a&calc', 'a;rm', '../evil', 'a@$(x)'])('refuse "%s"', (name) => expect(isValidSpec(name)).toBe(false));
});
