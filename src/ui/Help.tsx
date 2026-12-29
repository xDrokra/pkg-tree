import { Box, Text } from 'ink';

const COMMANDS: [keys: string, description: string][] = [
  ['j / k', 'move down / up (arrows work too)'],
  ['5j', 'move down 5 rows'],
  ['gg / G', 'go to top / bottom'],
  ['12G  :12', 'go to row 12'],
  ['ctrl+d / ctrl+u', 'half page down / up'],
  ['ctrl+f / ctrl+b', 'page down / up'],
  ['H / M / L', 'go to top / middle / bottom of the screen'],
  ['tab  h / l', 'switch view'],
  [':installed', 'go to the installed packages'],
  ['/', 'filter installed packages (in search: edit the search)'],
  [':s text', 'search the registry'],
  ['i  :i name', 'install'],
  ['shift+i', 'install as dev dependency'],
  ['space', 'select / unselect a package'],
  ['a', 'select / unselect everything outdated'],
  ['u  :u', 'update to latest (the selection, if any)'],
  ['x  :x name', 'remove (the selection, if any)'],
  ['r  :r', 'reload'],
  ['esc', 'cancel, clear filter and selection'],
  ['?  :help', 'open / close this help'],
  ['q  :q', 'quit'],
];

export const HELP_COUNT = COMMANDS.length;

const SURROUNDING_LINES = 5;

export function helpCapacity(terminalRows: number): number {
  return Math.max(1, Math.min(HELP_COUNT, terminalRows - SURROUNDING_LINES));
}

export function Help({ top, capacity }: { top: number; capacity: number }) {
  return (
    <Box flexDirection="column" borderStyle="round" borderColor="cyan" paddingX={1}>
      {COMMANDS.slice(top, top + capacity).map(([keys, description]) => (
        <Box key={keys}>
          <Box width={17} flexShrink={0}>
            <Text color="yellow">{keys}</Text>
          </Box>
          <Text wrap="truncate-end">{description}</Text>
        </Box>
      ))}
    </Box>
  );
}
