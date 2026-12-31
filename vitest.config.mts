import { realpathSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// VS Code can open a Windows terminal at "c:\" instead of "C:\". Vitest then loads itself twice and finds no tests,
// so settle on the real spelling first.
const root = realpathSync.native('.');
process.chdir(root);

export default defineConfig({
  root,
  resolve: { alias: { '@': root } },
  test: { include: ['test/**/*.test.ts'] },
});
