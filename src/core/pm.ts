import { spawn } from 'cross-spawn';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { projectDirs, readText } from './paths.js';
import type { PackageManager } from './types.js';

function declaredPackageManager(dir: string): PackageManager | undefined {
  const m = /"packageManager"\s*:\s*"(npm|pnpm|yarn|bun)@(\d+)/.exec(readText(join(dir, 'package.json')));
  if (m?.[1] === 'yarn' && Number(m[2]) >= 2) return 'yarn-berry';
  return m?.[1] as PackageManager | undefined;
}

export function detectPackageManager(cwd: string): PackageManager {
  for (const dir of projectDirs(cwd)) {
    const has = (file: string) => existsSync(join(dir, file));
    const declared = declaredPackageManager(dir);
    if (declared) return declared;
    if (has('pnpm-lock.yaml')) return 'pnpm';
    if (has('yarn.lock')) return readText(join(dir, 'yarn.lock')).includes('__metadata:') ? 'yarn-berry' : 'yarn';
    if (has('bun.lock') || has('bun.lockb')) return 'bun';
    if (has('package-lock.json') || has('npm-shrinkwrap.json')) return 'npm';
  }
  return 'npm';
}

/** Accepts only `[@scope/]name[@version]`, so a crafted name can never reach the package manager as a flag. */
export function isValidSpec(spec: string): boolean {
  return /^(?:@[a-z0-9~_][\w.~-]*\/)?[a-z0-9~_][\w.~-]*(?:@[~^]?[\w][\w.+-]*)?$/i.test(spec);
}

export type PmAction = 'install' | 'update' | 'remove';

export function buildCommand(pm: PackageManager, action: PmAction, names: string[], dev = false): string[] {
  switch (action) {
    case 'install':
      return [pm === 'npm' ? 'install' : 'add', ...names, ...(dev ? ['-D'] : [])];
    case 'update':
      if (pm === 'npm') return ['install', ...names.map((name) => `${name}@latest`)];
      if (pm === 'yarn-berry') return ['up', ...names];
      return [pm === 'yarn' ? 'upgrade' : 'update', ...names, '--latest'];
    case 'remove':
      return ['remove', ...names];
  }
}

interface RunOptions {
  onData?: (chunk: string) => void;
  signal?: AbortSignal;
}

export interface RunResult {
  ok: boolean;
  stdout: string;
  /** stdout and stderr, in the order they were printed */
  output: string;
}

export function runPm(cwd: string, pm: PackageManager, args: string[], { onData, signal }: RunOptions = {}): Promise<RunResult> {
  return new Promise((resolve) => {
    const child = spawn(pm === 'yarn-berry' ? 'yarn' : pm, args, { cwd, signal, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let output = '';
    child.stdout!.setEncoding('utf8').on('data', (chunk: string) => {
      stdout += chunk;
      output += chunk;
      onData?.(chunk);
    });
    child.stderr!.setEncoding('utf8').on('data', (chunk: string) => {
      output += chunk;
      onData?.(chunk);
    });
    child.on('error', (e) => resolve({ ok: false, stdout, output: String(e) }));
    child.on('close', (code) => resolve({ ok: code === 0, stdout, output }));
  });
}
