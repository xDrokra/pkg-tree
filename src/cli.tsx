#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { render } from 'ink';
import { APP_NAME, APP_VERSION } from './core/meta.js';
import { App } from './ui/App.js';

const HELP = `${APP_NAME} ${APP_VERSION}
Browse, update and audit the npm packages of a project from the terminal.

Usage: ${APP_NAME} [folder]

  folder           project to open (default: current folder)
  -h, --help       show this help
  -v, --version    show the version

Press ? inside the app for the list of keys.`;

function fail(message: string): never {
  console.error(`${APP_NAME}: ${message}`);
  process.exit(1);
}

function readArgs() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: { help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } },
    });
  } catch (e) {
    return fail(`${(e as Error).message}\nTry '${APP_NAME} --help'.`);
  }
}

const { values, positionals } = readArgs();

if (values.help) {
  console.log(HELP);
} else if (values.version) {
  console.log(APP_VERSION);
} else {
  if (positionals.length > 1) fail('expected a single folder');
  const cwd = resolve(positionals[0] ?? '.');
  if (!existsSync(join(cwd, 'package.json'))) fail(`no package.json found in ${cwd}`);
  if (!process.stdin.isTTY) fail('an interactive terminal is required');
  render(<App cwd={cwd} />);
}
