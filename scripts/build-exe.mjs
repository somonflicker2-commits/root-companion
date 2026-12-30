import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const rootDir = process.cwd();

console.log('=== [1/3] Building TypeScript & Vite Client ===');
execSync('npm.cmd run build', { stdio: 'inherit', cwd: rootDir });

console.log('=== [2/3] Bundling Standalone LAN Server (dist/server/index.mjs) ===');
await build({
  entryPoints: [path.join(rootDir, 'src', 'server', 'index.ts')],
  outfile: path.join(rootDir, 'dist', 'server', 'index.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  packages: 'external',
});

console.log('=== [3/3] Compiling Native Windows GUI Application (RootCompanion.exe) ===');
execSync('cargo build --release', {
  stdio: 'inherit',
  cwd: path.join(rootDir, 'desktop'),
});

const builtExe = path.join(rootDir, 'desktop', 'target', 'release', 'RootCompanion.exe');
const outExe = path.join(rootDir, 'RootCompanion.exe');
fs.copyFileSync(builtExe, outExe);
console.log(`\nГотово! Нативное приложение собрано: ${outExe}`);
