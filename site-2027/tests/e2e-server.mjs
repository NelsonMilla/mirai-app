// Run a snapshot with its own Next lock, config and temporary preview inbox.
// The snapshot never reads the developer's .env files or inherits storage
// credentials. HOME isolates the default preview inbox from real submissions.
import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';

const root = mkdtempSync(join(tmpdir(), 'mirai-e2e-'));
process.on('exit', () => rmSync(root, { force: true, recursive: true }));
for (const name of ['app', 'components', 'content', 'lib', 'next.config.ts', 'package.json', 'tsconfig.json']) {
  cpSync(name, join(root, name), { recursive: true });
}
for (const name of ['node_modules', 'public']) symlinkSync(resolve(name), join(root, name), 'dir');
// Use the page's font fallbacks for Google fonts in offline tests. Switzer is local.
const fonts = join(root, 'fonts.cjs');
writeFileSync(fonts, "module.exports = new Proxy({}, { get: () => '@font-face{font-family:Fallback;src:local(Arial)}' })");
const child = spawn(process.execPath, [
  resolve('node_modules/next/dist/bin/next'), 'dev', '--webpack', '--hostname', '127.0.0.1', '--port', '4351',
], {
  cwd: root, stdio: 'inherit',
  env: {
    PATH: process.env.PATH, HOME: root, NODE_ENV: 'development',
    NEXT_TELEMETRY_DISABLED: '1', NEXT_FONT_GOOGLE_MOCKED_RESPONSES: fonts,
  },
});
process.on('SIGTERM', () => child.kill('SIGTERM'));
child.on('exit', code => { process.exitCode = code ?? 0; });
