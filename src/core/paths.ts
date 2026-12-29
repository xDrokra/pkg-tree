import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export function readText(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

function isWorkspaceRoot(dir: string): boolean {
  return existsSync(join(dir, 'pnpm-workspace.yaml')) || /"workspaces"\s*:/.test(readText(join(dir, 'package.json')));
}

/**
 * The folders that make up the project, nearest first: from `cwd` up to its workspace root.
 * Outside a workspace it is just `cwd`: config files in unrelated parent folders must not be trusted.
 */
export function projectDirs(cwd: string): string[] {
  const start = resolve(cwd);
  const dirs = [start];
  for (let dir = start; ; dir = dirname(dir)) {
    if (dir !== start) dirs.push(dir);
    if (isWorkspaceRoot(dir)) return dirs;
    if (dir === dirname(dir)) return [start];
  }
}
