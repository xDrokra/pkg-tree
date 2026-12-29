import { Box, Text } from 'ink';
import type { AuditState, InstalledPackage, Severity } from '../core/types.js';
import { SEVERITY_COLOR } from './format.js';

const ORDER: Severity[] = ['critical', 'high', 'moderate', 'low', 'info'];

interface Props {
  folder: string;
  packages: InstalledPackage[];
  audit: AuditState;
}

export function Summary({ folder, packages, audit }: Props) {
  const count = (f: (p: InstalledPackage) => boolean) => packages.filter(f).length;
  const upToDate = count((p) => p.status === 'up-to-date');
  const patchMinor = count((p) => p.status === 'patch' || p.status === 'minor');
  const major = count((p) => p.status === 'major');
  const checking = count((p) => p.status === 'unknown' && p.latest === undefined);

  return (
    <Box borderStyle="round" borderColor="gray" paddingX={1} gap={2}>
      <Text bold color="yellow">[{folder}]</Text>
      <Text>
        <Text bold>{packages.length}</Text> packages
      </Text>
      <Text>
        {checking > 0 ? (
          <Text dimColor>checking versions…</Text>
        ) : (
          <>
            <Text color="green">✓ {upToDate}</Text> <Text color="yellow">↑ {patchMinor}</Text> <Text color="red">⇑ {major}</Text>
          </>
        )}
      </Text>
      <Text>
        {audit.status === 'loading' && <Text dimColor>auditing…</Text>}
        {audit.status === 'error' && <Text color="red" wrap="truncate-end">audit: {audit.reason}</Text>}
        {audit.status === 'done' &&
          (audit.total === 0 ? (
            <Text color="green">audit: no vulnerabilities</Text>
          ) : (
            <>
              <Text>audit: </Text>
              {ORDER.filter((s) => audit.counts[s] > 0).map((s) => (
                <Text key={s} color={SEVERITY_COLOR[s]}>
                  {audit.counts[s]} {s}{' '}
                </Text>
              ))}
            </>
          ))}
      </Text>
    </Box>
  );
}
