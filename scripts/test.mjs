// Runs the unit tests. VS Code can open a Windows terminal at "c:\" instead of "C:\"; Vitest then loads itself twice
// and finds no tests, so start it from the folder's real spelling.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';

const root = realpathSync.native('.');
const run = spawnSync(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
process.exit(run.status ?? 1);
