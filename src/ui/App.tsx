import { useEffect, useMemo, useRef, useState } from 'react';
import { basename } from 'node:path';
import { Box, Text, useApp, useInput, useWindowSize, type Key } from 'ink';
import { APP_NAME } from '../core/meta.js';
import { loadRegistryConfig } from '../core/npmrc.js';
import { buildCommand, detectPackageManager, isValidSpec, runPm, type PmAction } from '../core/pm.js';
import type { InstalledPackage } from '../core/types.js';
import { Details } from './Details.js';
import { Help, HELP_COUNT, helpCapacity } from './Help.js';
import { PackageList, PAGE_SIZE, packageRows, resultRows, visibleRows } from './PackageList.js';
import { Summary } from './Summary.js';
import { truncate } from './format.js';
import { useDetails } from './useDetails.js';
import { useProject } from './useProject.js';
import { useSearch } from './useSearch.js';

const MESSAGE_MS = 5000;
const LOG_LINES = 4;

const isOutdated = ({ status }: InstalledPackage) => status === 'patch' || status === 'minor' || status === 'major';

const uniqueNames = (packages: InstalledPackage[]) => [...new Set(packages.map((p) => p.name))];

const describe = (names: string[]) => (names.length === 1 ? names[0]! : `${names.length} packages`);

const nonEmptyLines = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

function findErrorLine(output: string): string {
  const lines = nonEmptyLines(output);
  const isJustACode = (line: string) => /^npm (error|ERR!) (code|errno|syscall)\b/.test(line);
  return lines.find((line) => /error/i.test(line) && !isJustACode(line)) ?? lines.at(-1) ?? 'unknown error';
}

export function App({ cwd }: { cwd: string }) {
  const { exit } = useApp();
  const pm = useMemo(() => detectPackageManager(cwd), [cwd]);
  const registry = useMemo(() => loadRegistryConfig(cwd), [cwd]);
  const { packages, audit, isInvalid, refresh } = useProject(cwd, pm, registry);

  const [tab, setTab] = useState<'installed' | 'search'>('installed');
  const [cursor, setCursor] = useState(0);
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());
  const pendingCount = useRef('');
  const pendingG = useRef(false);

  const [isTyping, setIsTyping] = useState(false);
  const [commandLine, setCommandLine] = useState<string>();
  const [confirm, setConfirm] = useState<{ action: PmAction; names: string[]; text: string }>();
  const [running, setRunning] = useState<{ label: string; log: string[] }>();
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [helpScroll, setHelpScroll] = useState(0);
  const helpCapacityNow = helpCapacity(useWindowSize().rows);
  const helpMaxScroll = HELP_COUNT - helpCapacityNow;
  const helpTop = Math.min(helpScroll, helpMaxScroll);

  const { results, error: searchError, isSearching } = useSearch(registry, query);
  const isInstalledTab = tab === 'installed';
  const filtered = packages.filter((p) => p.name.toLowerCase().includes(filter.trim().toLowerCase()));
  const itemCount = isInstalledTab ? filtered.length : results.length;
  const pkg = isInstalledTab ? filtered[cursor] : undefined;
  const selectedName = isInstalledTab ? pkg?.name : results[cursor]?.name;
  const detailsState = useDetails(registry, pkg?.status === 'local' ? undefined : selectedName, pkg?.installed);
  const rows = visibleRows(isInstalledTab ? packageRows(filtered) : resultRows(results), cursor);

  const moveTo = (index: number) => setCursor(Math.max(0, Math.min(index, itemCount - 1)));

  useEffect(() => setCursor((prev) => Math.max(0, Math.min(prev, itemCount - 1))), [itemCount]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(undefined), MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [message]);

  const showInfo = (text: string) => setMessage({ ok: true, text });
  const showError = (text: string) => setMessage({ ok: false, text });

  const openTab = (next: typeof tab) => {
    setTab(next);
    setCursor(0);
  };

  const openHelp = () => {
    setHelpScroll(0);
    setIsHelpOpen(true);
  };

  const runAction = async (action: PmAction, names: string[], dev = false) => {
    if (names.length === 0) return showError(`Nothing to ${action}`);
    const invalid = names.find((name) => !isValidSpec(name));
    if (invalid) return showError(`Not a valid package name: ${invalid}`);

    const label = `${action} ${describe(names)}`;
    setMessage(undefined);
    setRunning({ label, log: [] });
    const { ok, output } = await runPm(cwd, pm, buildCommand(pm, action, names, dev), {
      onData: (chunk) =>
        setRunning((prev) => prev && { label, log: [...prev.log, ...nonEmptyLines(chunk)].slice(-LOG_LINES) }),
    });
    setRunning(undefined);
    if (!ok) return showError(`${label} failed: ${truncate(findErrorLine(output), 100)}`);
    showInfo(`${label}: done`);
    setMarked(new Set());
    void refresh();
  };

  const targets = (): InstalledPackage[] => {
    if (!isInstalledTab) return [];
    if (marked.size > 0) return packages.filter((p) => marked.has(p.name));
    return pkg ? [pkg] : [];
  };

  const requestUpdate = () => {
    const outdated = targets().filter(isOutdated);
    const names = uniqueNames(outdated);
    const majors = uniqueNames(outdated.filter((p) => p.status === 'major'));
    if (names.length === 0) return showInfo('Nothing to update');
    if (names.length === 1 && majors.length === 0) return void runAction('update', names);
    const warning = majors.length > 0 ? ` Major, may break things: ${majors.join(', ')}.` : '';
    setConfirm({ action: 'update', names, text: `Update ${describe(names)}?${warning}` });
  };

  const requestRemove = (names = uniqueNames(targets())) => {
    if (names.length === 0) return showError('Nothing to remove');
    setConfirm({ action: 'remove', names, text: `Remove ${names.join(', ')}?` });
  };

  const toggleMark = (name: string) => {
    const next = new Set(marked);
    if (!next.delete(name)) next.add(name);
    setMarked(next);
    moveTo(cursor + 1);
  };

  const toggleOutdated = () => {
    const names = uniqueNames(filtered.filter(isOutdated));
    if (names.length === 0) return showInfo('Everything is up to date');
    const allMarked = names.every((name) => marked.has(name));
    setMarked(new Set(allMarked ? [] : [...marked, ...names]));
  };

  const runCommand = (line: string) => {
    const [command = '', ...args] = line.trim().split(/\s+/);
    if (/^\d+$/.test(command)) return moveTo(Number(command) - 1);
    switch (command) {
      case '':
        return;
      case 'q':
      case 'quit':
        return exit();
      case 'h':
      case 'help':
        return openHelp();
      case 'r':
      case 'refresh':
        return void refresh();
      case 'installed':
        return openTab('installed');
      case 's':
      case 'search':
        openTab('search');
        return setQuery(args.join(' '));
      case 'i':
      case 'install':
        if (args.length === 0 && !isInstalledTab && selectedName) args.push(selectedName);
        return void runAction('install', args);
      case 'u':
      case 'update':
        return requestUpdate();
      case 'x':
      case 'remove':
        return requestRemove(args.length > 0 ? args : undefined);
      default:
        showError(`Unknown command: ${command}`);
    }
  };

  const handleHelpKey = (input: string, key: Key) => {
    if (key.escape || input === '?' || input === 'q') setIsHelpOpen(false);
    else if (key.downArrow || input === 'j') setHelpScroll(Math.min(helpTop + 1, helpMaxScroll));
    else if (key.upArrow || input === 'k') setHelpScroll(Math.max(helpTop - 1, 0));
  };

  const handleCommandLineKey = (line: string, input: string, key: Key) => {
    if (key.return) {
      setCommandLine(undefined);
      runCommand(line);
    } else if (key.escape) setCommandLine(undefined);
    else if (key.backspace || key.delete) setCommandLine(line ? line.slice(0, -1) : undefined);
    else if (!key.ctrl && !key.meta) setCommandLine(line + input);
  };

  const handleTypingKey = (input: string, key: Key) => {
    const setText = isInstalledTab ? setFilter : setQuery;
    if (key.return) return setIsTyping(false);
    if (key.escape) {
      setIsTyping(false);
      if (isInstalledTab) setFilter('');
    } else if (key.backspace || key.delete) setText((text) => text.slice(0, -1));
    else if (!key.ctrl && !key.meta) setText((text) => text + input);
    setCursor(0);
  };

  const handleMovement = (input: string, key: Key, count?: number): boolean => {
    const indexes = rows.flatMap((row) => (row.type === 'header' ? [] : [row.index]));
    const halfPage = Math.floor(PAGE_SIZE / 2);
    if (key.ctrl) {
      if (input === 'd') moveTo(cursor + halfPage);
      else if (input === 'u') moveTo(cursor - halfPage);
      else if (input === 'f') moveTo(cursor + PAGE_SIZE);
      else if (input === 'b') moveTo(cursor - PAGE_SIZE);
      return true;
    }
    if (key.downArrow || input === 'j') moveTo(cursor + (count ?? 1));
    else if (key.upArrow || input === 'k') moveTo(cursor - (count ?? 1));
    else if (input === 'G') moveTo((count ?? itemCount) - 1);
    else if (input === 'H') moveTo(indexes[0] ?? 0);
    else if (input === 'M') moveTo(indexes[Math.floor(indexes.length / 2)] ?? 0);
    else if (input === 'L') moveTo(indexes.at(-1) ?? 0);
    else return false;
    return true;
  };

  const handleListKey = (input: string, key: Key) => {
    if (/^[1-9]$/.test(input) || (input === '0' && pendingCount.current)) {
      pendingCount.current += input;
      return;
    }
    if (input === 'g' && !pendingG.current) {
      pendingG.current = true;
      return;
    }
    const count = pendingCount.current ? Number(pendingCount.current) : undefined;
    pendingCount.current = '';
    pendingG.current = false;

    if (key.escape) {
      setFilter('');
      setMarked(new Set());
      return;
    }
    if (input === 'g') return moveTo((count ?? 1) - 1);
    if (handleMovement(input, key, count)) return;
    if (key.tab || input === 'h' || input === 'l') return openTab(isInstalledTab ? 'search' : 'installed');

    switch (input) {
      case '/':
        if (isInstalledTab) setFilter('');
        return setIsTyping(true);
      case ':':
        setMessage(undefined);
        return setCommandLine('');
      case '?':
        return openHelp();
      case 'r':
        return void refresh();
      case 'q':
        return exit();
    }
    if (!selectedName) return;
    if (isInstalledTab) {
      if (input === 'u') requestUpdate();
      else if (input === 'x') requestRemove();
      else if (input === 'a') toggleOutdated();
      else if (input === ' ') toggleMark(selectedName);
    } else if (input === 'i' || input === 'I') void runAction('install', [selectedName], input === 'I');
  };

  useInput((input, key) => {
    if (running) return;
    if (isHelpOpen) return handleHelpKey(input, key);
    if (commandLine !== undefined) return handleCommandLineKey(commandLine, input, key);
    if (confirm) {
      setConfirm(undefined);
      if (input.toLowerCase() === 'y') void runAction(confirm.action, confirm.names);
      return;
    }
    if (isTyping) return handleTypingKey(input, key);
    handleListKey(input, key);
  });

  const renderSearchBar = () => {
    if (isInstalledTab && !isTyping && !filter) return null;
    return (
      <Box>
        <Text color="yellow">/ </Text>
        <Text>{isInstalledTab ? filter : query}</Text>
        {isTyping && <Text inverse> </Text>}
        {isInstalledTab && !isTyping && <Text dimColor>  (filter, esc to clear · {filtered.length}/{packages.length})</Text>}
        {!isInstalledTab && isSearching && <Text dimColor>  searching…</Text>}
        {!isInstalledTab && !isSearching && searchError && <Text color="red">  {searchError}</Text>}
      </Box>
    );
  };

  const renderContent = () => {
    if (isHelpOpen) return <Help top={helpTop} capacity={helpCapacityNow} />;
    if (isInstalledTab && isInvalid) return <Text color="red">No valid package.json in {cwd} (r to reload, q to quit)</Text>;
    const emptyText = !isInstalledTab ? 'Press / to search the registry' : filter ? 'No matches' : 'No dependencies';
    return (
      <>
        {isInstalledTab && <Summary folder={basename(cwd)} packages={packages} audit={audit} />}
        {renderSearchBar()}
        <Box>
          <PackageList rows={rows} cursor={cursor} marked={marked} emptyText={emptyText} />
          <Details name={selectedName} pkg={pkg} state={detailsState} />
        </Box>
      </>
    );
  };

  const renderStatus = () => {
    if (commandLine !== undefined) return <Text><Text color="yellow">:</Text>{commandLine}<Text inverse> </Text></Text>;
    if (confirm) return <Text color="yellow">{confirm.text} (y/N)</Text>;
    if (running) {
      return (
        <Box flexDirection="column">
          <Text color="yellow">⏳ {running.label}…</Text>
          {running.log.map((line, i) => <Text key={i} dimColor wrap="truncate-end">  {line}</Text>)}
        </Box>
      );
    }
    return message && <Text color={message.ok ? 'green' : 'red'}>{message.text}</Text>;
  };

  const hints = () => {
    if (isHelpOpen) {
      const scroll = helpMaxScroll > 0 ? `j/k scroll (${helpTop + helpCapacityNow}/${HELP_COUNT}) · ` : '';
      return `${scroll}? or esc to close`;
    }
    if (!isInstalledTab) return 'j/k move · i install · shift+i as dev · / search · tab view · ? help · q quit';
    if (marked.size > 0) return `${marked.size} selected · space toggle · u update · x remove · esc clear · ? help`;
    return 'j/k move · space select · u update · x remove · / filter · ? help · q quit';
  };

  return (
    <Box flexDirection="column">
      <Box gap={2}>
        <Text bold color="green">{APP_NAME}</Text>
        <Text color={isInstalledTab ? 'cyan' : undefined} bold={isInstalledTab}>[Installed]</Text>
        <Text color={isInstalledTab ? undefined : 'cyan'} bold={!isInstalledTab}>[Search]</Text>
      </Box>
      {renderContent()}
      {renderStatus()}
      <Text dimColor>{hints()}</Text>
    </Box>
  );
}
