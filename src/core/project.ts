import { readFile, realpath } from 'node:fs/promises';
import { join, sep } from 'node:path';
import semver from 'semver';
import { projectDirs } from './paths.js';
import type { DepKind, InstalledPackage, UpdateStatus } from './types.js';

const KINDS: DepKind[] = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

async function readJson(path: string): Promise<any | null> {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return null;
  }
}

/** False for git, file, workspace, URL and alias dependencies: looking up their name would find an unrelated package. */
export function isRegistryRange(range: string): boolean {
  const isTag = /^[a-z][\w.-]*$/i.test(range);
  return semver.validRange(range) !== null || isTag || range.startsWith('catalog:');
}

async function findInstalled(cwd: string, name: string): Promise<{ version: string | null; isWorkspaceLink: boolean }> {
  for (const dir of projectDirs(cwd)) {
    const path = join(dir, 'node_modules', name);
    const meta = await readJson(join(path, 'package.json'));
    if (!meta) continue;
    const isWorkspaceLink = !(await realpath(path)).split(sep).includes('node_modules');
    return { version: meta.version ?? null, isWorkspaceLink };
  }
  return { version: null, isWorkspaceLink: false };
}

async function readDependency(cwd: string, kind: DepKind, name: string, range: string): Promise<InstalledPackage> {
  const { version: installed, isWorkspaceLink } = await findInstalled(cwd, name);
  const isLocal = isWorkspaceLink || !isRegistryRange(range);
  return { name, kind, range, installed, status: isLocal ? 'local' : computeStatus(installed, null) };
}

/** Returns null when package.json is missing or invalid. */
export async function readProject(cwd: string): Promise<InstalledPackage[] | null> {
  const pkg = await readJson(join(cwd, 'package.json'));
  if (!pkg) return null;
  return Promise.all(
    KINDS.flatMap((kind) =>
      Object.entries<string>(pkg[kind] ?? {})
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, range]) => readDependency(cwd, kind, name, range)),
    ),
  );
}

export function computeStatus(installed: string | null, latest: string | null): UpdateStatus {
  if (!installed) return 'not-installed';
  if (!semver.valid(installed) || !semver.valid(latest)) return 'unknown';
  if (semver.gte(installed, latest!)) return 'up-to-date';
  const diff = semver.diff(installed, latest!);
  if (diff === 'major' || diff === 'premajor') return 'major';
  if (diff === 'minor' || diff === 'preminor') return 'minor';
  return 'patch';
}
