export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'yarn-berry' | 'bun';

export type DepKind = 'dependencies' | 'devDependencies' | 'optionalDependencies' | 'peerDependencies';

export type UpdateStatus = 'up-to-date' | 'patch' | 'minor' | 'major' | 'unknown' | 'not-installed' | 'local';

export type Severity = 'info' | 'low' | 'moderate' | 'high' | 'critical';

export interface InstalledPackage {
  name: string;
  kind: DepKind;
  range: string;
  installed: string | null;
  /** Undefined until the registry answers, null if it does not know the package */
  latest?: string | null;
  status: UpdateStatus;
  audit?: AuditInfo;
}

export interface AuditInfo {
  severity: Severity;
  titles: string[];
  /** Undefined when the package manager does not say */
  fixAvailable?: boolean;
}

export type AuditState =
  | { status: 'loading' }
  | { status: 'error'; reason: string }
  | { status: 'done'; counts: Record<Severity, number>; total: number };

export interface PackageDetails {
  latest: string;
  description?: string;
  license?: string;
  repository?: string;
  changelog?: string;
  keywords: string[];
  maintainers: string[];
  published?: string;
  unpackedSize?: number;
  dependencyCount: number;
}

export interface SearchResult {
  name: string;
  version: string;
}
