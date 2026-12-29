import type { RegistryConfig } from './npmrc.js';
import type { PackageDetails, SearchResult } from './types.js';

const FULL_METADATA = 'application/json';
const INSTALL_METADATA = 'application/vnd.npm.install-v1+json';

async function getJson(config: RegistryConfig, url: string, signal?: AbortSignal, accept = FULL_METADATA): Promise<any> {
  const headers = new Headers({ accept });
  const authorization = config.authFor(url);
  if (authorization) headers.set('authorization', authorization);
  const res = await fetch(url, { signal, headers });
  if (!res.ok) throw new Error(`${new URL(url).host} responded ${res.status}`);
  return res.json();
}

const packageUrl = (config: RegistryConfig, name: string) => `${config.registryFor(name)}/${name.replace('/', '%2f')}`;

export async function fetchLatestVersion(config: RegistryConfig, name: string, signal?: AbortSignal): Promise<string | null> {
  const url = packageUrl(config, name);
  try {
    return (await getJson(config, `${url}/latest`, signal)).version;
  } catch {
    // Some private registries do not implement /latest
  }
  try {
    return (await getJson(config, url, signal, INSTALL_METADATA))['dist-tags'].latest;
  } catch {
    return null;
  }
}

export async function fetchDetails(
  config: RegistryConfig,
  name: string,
  installed?: string | null,
  signal?: AbortSignal,
): Promise<PackageDetails> {
  const data = await getJson(config, packageUrl(config, name), signal);
  const versions = data.versions ?? {};
  const latest: string = data['dist-tags']?.latest ?? '';
  const shown = versions[installed ?? latest] ?? versions[latest] ?? {};
  const license = versions[latest]?.license ?? data.license;
  const repository = (data.repository?.url ?? data.repository)?.replace(/^git\+/, '').replace(/\.git$/, '');
  const githubRepo = repository?.match(/github\.com[:/]([^/]+\/[^/]+)\/?$/)?.[1];
  return {
    latest,
    description: data.description,
    license: license?.type ?? license,
    repository,
    changelog: githubRepo ? `https://github.com/${githubRepo}/releases` : data.homepage,
    keywords: data.keywords ?? [],
    maintainers: (data.maintainers ?? []).map((m: { name: string }) => m.name),
    published: data.time?.[installed ?? latest],
    unpackedSize: shown.dist?.unpackedSize,
    dependencyCount: Object.keys(shown.dependencies ?? {}).length,
  };
}

export async function searchRegistry(config: RegistryConfig, text: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const url = `${config.defaultRegistry}/-/v1/search?text=${encodeURIComponent(text)}&size=25`;
  const data = await getJson(config, url, signal);
  return data.objects.map((o: any) => ({ name: o.package.name, version: o.package.version }));
}
