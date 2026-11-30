import { execFileSync } from 'node:child_process';
execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd: new URL('../frontend/', import.meta.url), stdio: 'inherit' });
