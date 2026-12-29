import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

/** The command name, which is shorter than the scoped package name */
export const APP_NAME: string = Object.keys(pkg.bin)[0]!;
export const APP_VERSION: string = pkg.version;
