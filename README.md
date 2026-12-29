# pkg-tree

A terminal UI to browse, update and audit the npm packages of a project. Built with TypeScript and [Ink](https://github.com/vadimdemedes/ink).

![pkg-tree showing the packages of a project](docs/screenshot.png)

`✓` up to date · `↑` patch or minor update · `⇑` major update · `✗` not installed · `·` local or git dependency · `!` known vulnerability

## Usage

Requires Node.js 22 or later. Try it without installing:

```
npx @xdrokra/pkg-tree
```

Or install it, then run it inside a project or pass the folder:

```
npm install -g @xdrokra/pkg-tree
```

```
pkg-tree
pkg-tree path/to/project
```

## Features

- See what is installed, what is outdated and how big each update is
- Update or remove one package, or select several and do it in one go
- Search the registry and install, also as a dev dependency
- Security audit, with the advisories of each package
- Works with npm, pnpm, Yarn (1 and 2+) and Bun, detected from the lockfile or the `packageManager` field
- Works inside workspaces and with private registries

## Keys

| Key | Action |
| --- | --- |
| `j` / `k`, arrows | move down / up (`5j` moves 5 rows) |
| `gg` / `G` | top / bottom (`12G` or `:12` goes to row 12) |
| `ctrl+d` / `ctrl+u`, `ctrl+f` / `ctrl+b` | half page / full page |
| `H` / `M` / `L` | top / middle / bottom of the screen |
| `tab`, `h` / `l` | switch view |
| `/` | filter installed packages, or edit the search |
| `space` | select / unselect a package |
| `a` | select / unselect everything outdated |
| `u` | update to latest (asks before a major or multiple updates) |
| `x` | remove (always asks) |
| `i` / `shift+i` | install / install as dev, in the Search view |
| `r` | reload |
| `esc` | cancel, clear filter and selection |
| `?` | help |
| `q` | quit |

`:` opens a command line: `:s text` search · `:i name` install · `:u` update · `:x name` remove · `:installed` · `:r` · `:help` · `:q`

## Development

```
npm install
npm run dev -- path/to/project
npm test
npm run typecheck
npm run build
```

## License

[MIT](LICENSE)
