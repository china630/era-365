import { spawnSync } from 'node:child_process';

const allowed = new Set(['all', 'hotel', 'clinic']);

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  if (index === -1) return '';
  return process.argv[index + 1] ?? '';
}

const fromEnv = process.env.UI_PIXEL_SUITE ?? '';
const suite = argValue('--suite') || fromEnv || 'all';
if (!allowed.has(suite)) {
  console.error('ui-pixel: suite must be all, hotel, or clinic');
  process.exit(2);
}

const update = process.argv.includes('--update') || process.env.UI_PIXEL_UPDATE === '1';
const suites = suite === 'all' ? ['hotel', 'clinic'] : [suite];

for (const name of suites) {
  const args = [
    'playwright',
    'test',
    '-c',
    'e2e/ui-pixel/playwright.config.ts',
    '--workers=1',
    `--project=${name}`,
  ];
  if (update) args.push('--update-snapshots');
  const result = spawnSync('npx', args, {
    stdio: 'inherit',
    env: { ...process.env, UI_PIXEL_SUITE: name },
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
