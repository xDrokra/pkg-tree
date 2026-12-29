import { useCallback, useEffect, useRef, useState } from 'react';
import { runAudit } from '../core/audit.js';
import type { RegistryConfig } from '../core/npmrc.js';
import { computeStatus, readProject } from '../core/project.js';
import { fetchLatestVersion } from '../core/registry.js';
import type { AuditState, InstalledPackage, PackageManager } from '../core/types.js';

export function useProject(cwd: string, pm: PackageManager, registry: RegistryConfig) {
  const [packages, setPackages] = useState<InstalledPackage[]>([]);
  const [audit, setAudit] = useState<AuditState>({ status: 'loading' });
  const [isInvalid, setIsInvalid] = useState(false);
  const controller = useRef<AbortController>(undefined);

  const refresh = useCallback(async () => {
    controller.current?.abort();
    controller.current = new AbortController();
    const { signal } = controller.current;

    const found = await readProject(cwd);
    if (signal.aborted) return;
    setIsInvalid(!found);
    setPackages(found ?? []);
    if (!found) return;

    const checkVersion = async (name: string) => {
      const latest = await fetchLatestVersion(registry, name, signal);
      if (signal.aborted) return;
      setPackages((prev) =>
        prev.map((p) => (p.name === name && p.status !== 'local' ? { ...p, latest, status: computeStatus(p.installed, latest) } : p)),
      );
    };
    const checkAudit = async () => {
      setAudit({ status: 'loading' });
      const installed = new Map(found.map((p) => [p.name, p.installed]));
      const { state, byPackage } = await runAudit(cwd, pm, installed, signal);
      if (signal.aborted) return;
      setAudit(state);
      setPackages((prev) => prev.map((p) => ({ ...p, audit: byPackage.get(p.name) })));
    };
    const names = new Set(found.filter((p) => p.status !== 'local').map((p) => p.name));
    await Promise.all([checkAudit(), ...[...names].map(checkVersion)]);
  }, [cwd, pm, registry]);

  useEffect(() => {
    void refresh();
    return () => controller.current?.abort();
  }, [refresh]);

  return { packages, audit, isInvalid, refresh };
}
