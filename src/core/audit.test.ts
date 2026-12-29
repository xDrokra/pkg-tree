import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runAudit } from './audit.js';
import type { PackageManager } from './types.js';

const runPm = vi.hoisted(() => vi.fn());
vi.mock('./pm.js', () => ({ runPm }));

const INSTALLED = new Map([['semver', '7.0.0'], ['express', '4.0.0']]);

const audit = (pm: PackageManager, stdout: string, ok = false) => {
  runPm.mockResolvedValue({ ok, stdout, output: stdout });
  return runAudit('/project', pm, INSTALLED);
};
const jsonLines = (...lines: unknown[]) => lines.map((line) => JSON.stringify(line)).join('\n');

beforeEach(() => runPm.mockReset());

describe('runAudit', () => {
  it('npm: flags direct dependencies, not nested copies', async () => {
    const { byPackage, state } = await audit(
      'npm',
      JSON.stringify({
        vulnerabilities: {
          express: { isDirect: true, severity: 'moderate', via: ['qs'], fixAvailable: false },
          semver: { isDirect: false, severity: 'high', via: [{ title: 'ReDoS' }], fixAvailable: true },
        },
        metadata: { vulnerabilities: { moderate: 1, high: 1, total: 2 } },
      }),
    );
    expect([...byPackage]).toEqual([['express', { severity: 'moderate', titles: ['via qs'], fixAvailable: false }]]);
    expect(state).toMatchObject({ status: 'done', total: 2 });
  });

  it('pnpm: traces a vulnerability to its direct dependency and keeps the highest severity', async () => {
    const { byPackage } = await audit(
      'pnpm',
      JSON.stringify({
        advisories: {
          1: { module_name: 'qs', severity: 'low', title: 'a', patched_versions: '>=1', findings: [{ paths: ['.>express>qs'] }] },
          2: { module_name: 'express', severity: 'critical', title: 'b', patched_versions: '<0.0.0', findings: [{ paths: ['.>express'] }] },
        },
        metadata: { vulnerabilities: { low: 1, critical: 1 } },
      }),
    );
    expect([...byPackage]).toEqual([['express', { severity: 'critical', titles: ['a (via qs)', 'b'], fixAvailable: false }]]);
  });

  it('yarn 1', async () => {
    const advisory = { module_name: 'qs', severity: 'high', title: 'a', patched_versions: '>=1' };
    const { byPackage, state } = await audit(
      'yarn',
      jsonLines(
        { type: 'auditAdvisory', data: { resolution: { path: 'express>qs' }, advisory } },
        { type: 'auditSummary', data: { vulnerabilities: { high: 1 } } },
      ),
    );
    expect(byPackage.get('express')).toEqual({ severity: 'high', titles: ['a (via qs)'], fixAvailable: true });
    expect(state).toMatchObject({ status: 'done', total: 1 });
  });

  it.each([
    ['7.0.0', true],
    ['5.0.0 || 6.0.0', false],
  ])('yarn 2+ and bun: affected versions "%s" flag semver 7.0.0: %s', async (range, isFlagged) => {
    const berry = await audit('yarn-berry', jsonLines({ value: 'semver', children: { Issue: 'a', Severity: 'high', 'Vulnerable Versions': range } }));
    const bun = await audit('bun', JSON.stringify({ semver: [{ title: 'a', severity: 'high', vulnerable_versions: range }] }));
    for (const { byPackage, state } of [berry, bun]) {
      expect(byPackage.has('semver')).toBe(isFlagged);
      expect(state).toMatchObject({ status: 'done', total: 1 });
    }
  });

  it('never reports a failed audit as clean', async () => {
    expect((await audit('yarn-berry', '', false)).state.status).toBe('error');
    expect((await audit('npm', 'not json')).state.status).toBe('error');
    expect((await audit('yarn-berry', '', true)).state).toMatchObject({ status: 'done', total: 0 });
  });
});
