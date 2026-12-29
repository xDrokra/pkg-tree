import type { UpdateStatus } from '../core/types.js';

export const STATUS_COLOR: Record<UpdateStatus, string> = {
  'up-to-date': 'green',
  patch: 'cyan',
  minor: 'yellow',
  major: 'red',
  unknown: 'gray',
  'not-installed': 'magenta',
  local: 'gray',
};

export const STATUS_ICON: Record<UpdateStatus, string> = {
  'up-to-date': '✓',
  patch: '↑',
  minor: '↑',
  major: '⇑',
  unknown: '?',
  'not-installed': '✗',
  local: '·',
};

export function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

export function formatBytes(n?: number): string {
  if (n == null) return 'n/a';
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}

export function formatAge(iso?: string, now = Date.now()): string {
  if (!iso) return 'n/a';
  const days = Math.floor((now - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return 'today';
  const ago = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  if (days < 30) return ago(days, 'day');
  const months = Math.floor(days / 30);
  if (months < 12) return ago(months, 'month');
  return ago(Math.max(1, Math.floor(days / 365)), 'year');
}

export const SEVERITY_COLOR: Record<string, string> = {
  info: 'gray',
  low: 'cyan',
  moderate: 'yellow',
  high: 'red',
  critical: 'magenta',
};
