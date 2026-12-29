import semver from 'semver';
import { runPm } from './pm.js';
import type { AuditInfo, AuditState, PackageManager, Severity } from './types.js';

const SEVERITIES: Severity[] = ['info', 'low', 'moderate', 'high', 'critical'];

type Counts = Partial<Record<Severity, number>>;
type InstalledVersions = Map<string, string | null>;

export interface AuditResult {
  /** Keyed by direct dependency */
  byPackage: Map<string, AuditInfo>;
  state: AuditState;
}

interface Advisory {
  directDependency: string;
  vulnerablePackage: string;
  severity: Severity;
  title: string;
  fixAvailable?: boolean;
}

const failed = (reason: string): AuditResult => ({ byPackage: new Map(), state: { status: 'error', reason } });

function done(byPackage: Map<string, AuditInfo>, counts: Counts): AuditResult {
  const all = Object.fromEntries(SEVERITIES.map((s) => [s, counts[s] ?? 0])) as Record<Severity, number>;
  const total = Object.values(all).reduce((sum, n) => sum + n, 0);
  return { byPackage, state: { status: 'done', counts: all, total } };
}

function groupByDependency(advisories: Advisory[]): Map<string, AuditInfo> {
  const grouped = new Map<string, AuditInfo>();
  for (const { directDependency, vulnerablePackage, severity, title, fixAvailable } of advisories) {
    const label = vulnerablePackage === directDependency ? title : `${title} (via ${vulnerablePackage})`;
    const info = grouped.get(directDependency) ?? { severity, titles: [], fixAvailable };
    if (SEVERITIES.indexOf(severity) > SEVERITIES.indexOf(info.severity)) info.severity = severity;
    if (!info.titles.includes(label)) info.titles.push(label);
    if (fixAvailable === false) info.fixAvailable = false;
    grouped.set(directDependency, info);
  }
  return grouped;
}

function countBySeverity(items: { severity: Severity }[]): Counts {
  const counts: Counts = {};
  for (const { severity } of items) counts[severity] = (counts[severity] ?? 0) + 1;
  return counts;
}

const hasPatch = (patchedVersions: string) => patchedVersions !== '<0.0.0';

const parseJsonLines = (text: string): any[] =>
  text.split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line));

export function parseNpmAudit(text: string): AuditResult {
  const json = JSON.parse(text);
  if (json.error) return failed(json.error.summary || json.error.code || 'failed');
  const byPackage = new Map<string, AuditInfo>();
  for (const [name, { isDirect, severity, via, fixAvailable }] of Object.entries<any>(json.vulnerabilities ?? {})) {
    if (!isDirect) continue;
    const titles = via.filter((v: any) => v.title).map((v: any) => v.title);
    byPackage.set(name, {
      severity,
      titles: titles.length > 0 ? titles : [`via ${via.join(', ')}`],
      fixAvailable: Boolean(fixAvailable),
    });
  }
  return done(byPackage, json.metadata?.vulnerabilities ?? {});
}

export function parsePnpmAudit(text: string): AuditResult {
  const json = JSON.parse(text);
  if (json.error) return failed(json.error.message || json.error.code || 'failed');
  const advisories = Object.values<any>(json.advisories ?? {}).flatMap((advisory): Advisory[] => {
    // e.g. ".>express>qs": the project, the direct dependency, the vulnerable package
    const paths: string[] = advisory.findings.flatMap((finding: any) => finding.paths);
    const directDependencies = new Set(paths.map((path) => path.split('>')[1]!.trim()));
    return [...directDependencies].map((directDependency) => ({
      directDependency,
      vulnerablePackage: advisory.module_name,
      severity: advisory.severity,
      title: advisory.title,
      fixAvailable: hasPatch(advisory.patched_versions),
    }));
  });
  return done(groupByDependency(advisories), json.metadata.vulnerabilities);
}

export function parseYarnAudit(text: string): AuditResult {
  const lines = parseJsonLines(text);
  const summary = lines.find((line) => line.type === 'auditSummary');
  if (!summary) return failed('not available');
  const advisories = lines
    .filter((line) => line.type === 'auditAdvisory')
    .map(({ data: { resolution, advisory } }): Advisory => ({
      directDependency: resolution.path.split('>')[0],
      vulnerablePackage: advisory.module_name,
      severity: advisory.severity,
      title: advisory.title,
      fixAvailable: hasPatch(advisory.patched_versions),
    }));
  return done(groupByDependency(advisories), summary.data.vulnerabilities);
}

interface NamedAdvisory {
  name: string;
  severity: Severity;
  title: string;
  vulnerableVersions: string;
}

/** Yarn 2+ and Bun only name the vulnerable package, which may be a nested copy of a safe direct dependency. */
function fromNamedAdvisories(advisories: NamedAdvisory[], installed: InstalledVersions): AuditResult {
  const affectingDirect = advisories.filter(({ name, vulnerableVersions }) => {
    const version = installed.get(name);
    return version && semver.satisfies(version, vulnerableVersions, { includePrerelease: true });
  });
  const byPackage = groupByDependency(
    affectingDirect.map(({ name, severity, title }) => ({ directDependency: name, vulnerablePackage: name, severity, title })),
  );
  return done(byPackage, countBySeverity(advisories));
}

export function parseYarnBerryAudit(text: string, installed: InstalledVersions): AuditResult {
  const advisories = parseJsonLines(text).map(({ value, children }) => ({
    name: value,
    severity: children.Severity,
    title: children.Issue,
    vulnerableVersions: children['Vulnerable Versions'],
  }));
  return fromNamedAdvisories(advisories, installed);
}

export function parseBunAudit(text: string, installed: InstalledVersions): AuditResult {
  const advisories = Object.entries<any[]>(JSON.parse(text)).flatMap(([name, list]) =>
    list.map(({ severity, title, vulnerable_versions }) => ({ name, severity, title, vulnerableVersions: vulnerable_versions })),
  );
  return fromNamedAdvisories(advisories, installed);
}

const PARSERS: Record<PackageManager, (text: string, installed: InstalledVersions) => AuditResult> = {
  npm: parseNpmAudit,
  pnpm: parsePnpmAudit,
  yarn: parseYarnAudit,
  'yarn-berry': parseYarnBerryAudit,
  bun: parseBunAudit,
};

export async function runAudit(
  cwd: string,
  pm: PackageManager,
  installed: InstalledVersions,
  signal?: AbortSignal,
): Promise<AuditResult> {
  const args = pm === 'yarn-berry' ? ['npm', 'audit', '--recursive', '--json'] : ['audit', '--json'];
  const { ok, stdout } = await runPm(cwd, pm, args, { signal });
  // A non-zero exit is normal when there are vulnerabilities, but not when nothing was printed
  if (!ok && !stdout.trim()) return failed('not available');
  try {
    return PARSERS[pm](stdout, installed);
  } catch {
    return failed('not available');
  }
}
