import { Box, Text } from 'ink';
import type { InstalledPackage, SearchResult } from '../core/types.js';
import { SEVERITY_COLOR, STATUS_COLOR, STATUS_ICON } from './format.js';

export const PAGE_SIZE = 15;

export type Row =
  | { type: 'header'; label: string }
  | { type: 'package'; index: number; pkg: InstalledPackage }
  | { type: 'result'; index: number; result: SearchResult };

export function packageRows(packages: InstalledPackage[]): Row[] {
  return packages.flatMap((pkg, index): Row[] => {
    const row: Row = { type: 'package', index, pkg };
    if (packages[index - 1]?.kind === pkg.kind) return [row];
    const count = packages.filter((p) => p.kind === pkg.kind).length;
    return [{ type: 'header', label: `${pkg.kind} (${count})` }, row];
  });
}

export const resultRows = (results: SearchResult[]): Row[] =>
  results.map((result, index) => ({ type: 'result', index, result }));

/** The page of rows around the cursor. */
export function visibleRows(rows: Row[], cursor: number): Row[] {
  const cursorRow = rows.findIndex((row) => row.type !== 'header' && row.index === cursor);
  const start = Math.max(0, Math.min(cursorRow - Math.floor(PAGE_SIZE / 2), rows.length - PAGE_SIZE));
  return rows.slice(start, start + PAGE_SIZE);
}

interface NameProps {
  name: string;
  width: number;
  isActive: boolean;
  isMarked?: boolean;
}

function Name({ name, width, isActive, isMarked }: NameProps) {
  return (
    <Box width={width}>
      <Text color={isMarked ? 'yellow' : isActive ? 'cyan' : undefined} bold={isActive} wrap="truncate-end">
        {name}
      </Text>
    </Box>
  );
}

const Cursor = ({ isActive }: { isActive: boolean }) => <Text color="cyan" bold>{isActive ? '▸ ' : '  '}</Text>;

function PackageRow({ pkg, isActive, isMarked }: { pkg: InstalledPackage; isActive: boolean; isMarked: boolean }) {
  const { name, status, installed, latest, audit } = pkg;
  const hasUpdate = installed && latest && status !== 'up-to-date';
  return (
    <Box>
      <Cursor isActive={isActive} />
      <Text color={STATUS_COLOR[status]}>{STATUS_ICON[status]} </Text>
      <Name name={name} width={20} isActive={isActive} isMarked={isMarked} />
      <Box width={2}>{audit && <Text color={SEVERITY_COLOR[audit.severity]}>!</Text>}</Box>
      <Text dimColor>{installed ?? '—'}</Text>
      {hasUpdate && <Text color={STATUS_COLOR[status]}> → {latest}</Text>}
    </Box>
  );
}

function ResultRow({ result, isActive }: { result: SearchResult; isActive: boolean }) {
  return (
    <Box>
      <Cursor isActive={isActive} />
      <Name name={result.name} width={32} isActive={isActive} />
      <Text dimColor>{result.version}</Text>
    </Box>
  );
}

interface Props {
  rows: Row[];
  cursor: number;
  marked: ReadonlySet<string>;
  emptyText: string;
}

export function PackageList({ rows, cursor, marked, emptyText }: Props) {
  return (
    <Box flexDirection="column" width={50} flexShrink={0} borderStyle="round" borderColor="gray" paddingX={1}>
      {rows.length === 0 && <Text dimColor>{emptyText}</Text>}
      {rows.map((row) => {
        if (row.type === 'header') return <Text key={row.label} bold color="blue">{row.label}</Text>;
        const isActive = row.index === cursor;
        if (row.type === 'result') return <ResultRow key={row.index} result={row.result} isActive={isActive} />;
        return <PackageRow key={row.index} pkg={row.pkg} isActive={isActive} isMarked={marked.has(row.pkg.name)} />;
      })}
    </Box>
  );
}
