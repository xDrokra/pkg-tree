import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { projectDirs, readText } from './paths.js';

type Env = Record<string, string | undefined>;

const DEFAULT_REGISTRY = 'https://registry.npmjs.org';

const withoutTrailingSlash = (url: string) => url.replace(/\/+$/, '');

export function parseNpmrc(text: string, env: Env): Map<string, string> {
  const expand = (s: string) => s.replace(/\$\{([^}]+)\}/g, (whole, name: string) => env[name] ?? whole);
  const values = new Map<string, string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const eq = line.indexOf('=');
    if (eq < 1 || line.startsWith('#') || line.startsWith(';')) continue;
    const value = line.slice(eq + 1).trim().replace(/^(["'])(.*)\1$/, '$2');
    values.set(expand(line.slice(0, eq).trim()), expand(value));
  }
  return values;
}

export class RegistryConfig {
  constructor(private readonly values: Map<string, string>) {}

  get defaultRegistry(): string {
    return withoutTrailingSlash(this.values.get('registry') ?? DEFAULT_REGISTRY);
  }

  registryFor(name: string): string {
    const scoped = name.startsWith('@') && this.values.get(`${name.split('/')[0]}:registry`);
    return scoped ? withoutTrailingSlash(scoped) : this.defaultRegistry;
  }

  /** Looks for credentials under the registry URL, then under each parent path, like npm does. */
  authFor(registry: string): string | undefined {
    const { host, pathname } = new URL(registry);
    let key = `//${host}${withoutTrailingSlash(pathname)}/`;
    while (key.length > '//'.length) {
      const token = this.values.get(`${key}:_authToken`);
      if (token) return `Bearer ${token}`;
      const basic = this.values.get(`${key}:_auth`);
      if (basic) return `Basic ${basic}`;
      const username = this.values.get(`${key}:username`);
      const password = this.values.get(`${key}:_password`);
      if (username && password) {
        const decoded = Buffer.from(password, 'base64').toString();
        return `Basic ${Buffer.from(`${username}:${decoded}`).toString('base64')}`;
      }
      key = key.replace(/([^/]+|\/)$/, '');
    }
    return undefined;
  }
}

function globalNpmrc(env: Env): string {
  if (process.platform === 'win32' && env.APPDATA) return join(env.APPDATA, 'npm', 'etc', 'npmrc');
  return join(dirname(dirname(process.execPath)), 'etc', 'npmrc');
}

function readEnvConfig(env: Env): Map<string, string> {
  const values = new Map<string, string>();
  for (const [name, value] of Object.entries(env)) {
    const key = /^npm_config_(.+)$/i.exec(name)?.[1];
    if (!key || !value) continue;
    const isCaseSensitive = key.startsWith('@') || key.startsWith('//');
    values.set(isCaseSensitive ? key : key.toLowerCase(), value);
  }
  return values;
}

export function loadRegistryConfig(cwd: string, env: Env = process.env): RegistryConfig {
  const fromEnv = readEnvConfig(env);
  const rootFirst = projectDirs(cwd).reverse();
  const npmrcFiles = [
    fromEnv.get('globalconfig') ?? globalNpmrc(env),
    fromEnv.get('userconfig') ?? join(homedir(), '.npmrc'),
    ...rootFirst.map((dir) => join(dir, '.npmrc')),
  ];

  const values = new Map(npmrcFiles.flatMap((file) => [...parseNpmrc(readText(file), env)]));
  for (const dir of rootFirst) {
    const yarnRegistry = /^npmRegistryServer:\s*["']?([^"'\s]+)/m.exec(readText(join(dir, '.yarnrc.yml')))?.[1];
    if (yarnRegistry) values.set('registry', yarnRegistry);
  }
  return new RegistryConfig(new Map([...values, ...fromEnv]));
}
