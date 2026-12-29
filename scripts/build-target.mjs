import { spawnSync } from 'node:child_process';

const target = process.argv[2] === 'ext' ? 'ext' : 'web';
console.log(`\n[newHomePage] Building target: ${target === 'ext' ? 'Chrome Extension (dist-ext)' : 'Web / iOS PWA (dist-web)'}...\n`);

const result = spawnSync('npx', ['vite', 'build'], {
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    VITE_TARGET: target,
  },
});

process.exit(result.status ?? 1);
