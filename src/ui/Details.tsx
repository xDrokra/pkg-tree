import { Box, Text } from 'ink';
import type { AuditInfo, InstalledPackage, PackageDetails } from '../core/types.js';
import { SEVERITY_COLOR, STATUS_COLOR, formatAge, formatBytes } from './format.js';
import type { DetailsState } from './useDetails.js';

const MAX_ADVISORIES = 3;

function Version({ pkg, details }: { pkg?: InstalledPackage; details?: PackageDetails }) {
  if (!pkg) return details && <Text>Latest version: <Text bold>{details.latest}</Text></Text>;
  const { installed, latest, status } = pkg;
  if (installed && latest && status !== 'up-to-date') {
    return (
      <Text>
        Version: <Text bold>{installed}</Text> → <Text color={STATUS_COLOR[status]}><Text bold>{latest}</Text> ({status} update)</Text>
      </Text>
    );
  }
  return (
    <Text>
      Version: <Text bold>{installed ?? 'not installed'}</Text>
      {status === 'up-to-date' && <Text color="green"> (up to date)</Text>}
    </Text>
  );
}

function Vulnerabilities({ audit }: { audit: AuditInfo }) {
  const fix = { true: ' (fix available)', false: ' (no automatic fix)', undefined: '' }[`${audit.fixAvailable}`];
  const hidden = audit.titles.length - MAX_ADVISORIES;
  return (
    <Box flexDirection="column" marginTop={1}>
      <Text color={SEVERITY_COLOR[audit.severity]} bold>Vulnerabilities: {audit.severity}{fix}</Text>
      {audit.titles.slice(0, MAX_ADVISORIES).map((title) => (
        <Text key={title} wrap="truncate-end">  • {title}</Text>
      ))}
      {hidden > 0 && <Text dimColor>  …and {hidden} more</Text>}
    </Box>
  );
}

function Field({ label, value }: { label: string; value?: string }) {
  return value ? <Text wrap="truncate-end" dimColor>{label}: {value}</Text> : null;
}

function RegistryInfo({ details }: { details: PackageDetails }) {
  return (
    <>
      {details.description && <Box marginTop={1}><Text>{details.description}</Text></Box>}
      <Box marginTop={1} flexDirection="column">
        <Text>Size: {formatBytes(details.unpackedSize)} · Dependencies: {details.dependencyCount}</Text>
        <Text>License: {details.license ?? 'n/a'}</Text>
        <Field label="Changelog" value={details.changelog} />
        <Field label="Repo" value={details.repository} />
        <Field label="Maintainers" value={details.maintainers.join(', ')} />
        <Field label="Keywords" value={details.keywords.join(', ')} />
      </Box>
    </>
  );
}

function RegistryStatus({ pkg, state }: { pkg?: InstalledPackage; state?: DetailsState }) {
  if (pkg?.status === 'local') return <Text dimColor>Not from the registry ({pkg.range}), so updates are not checked.</Text>;
  if (!state) return <Text dimColor>Loading from the registry…</Text>;
  if (state.error) return <Text color="red">{state.error}</Text>;
  return null;
}

interface Props {
  name?: string;
  /** Set only for packages of the project, not for search results */
  pkg?: InstalledPackage;
  state?: DetailsState;
}

export function Details({ name, pkg, state }: Props) {
  const details = state?.details;
  return (
    <Box flexDirection="column" borderStyle="round" borderColor="gray" paddingX={1} flexGrow={1}>
      {!name ? (
        <Text dimColor>No package selected</Text>
      ) : (
        <>
          <Box marginBottom={1}><Text bold color="cyan">{name}</Text></Box>
          <Version pkg={pkg} details={details} />
          {details?.published && <Text dimColor>Published {formatAge(details.published)}</Text>}
          {pkg?.audit && <Vulnerabilities audit={pkg.audit} />}
          <RegistryStatus pkg={pkg} state={state} />
          {details && <RegistryInfo details={details} />}
        </>
      )}
    </Box>
  );
}
