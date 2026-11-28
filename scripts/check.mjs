import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
for (const dir of ['public/js', 'src/server', 'scripts', 'test']) {
  for (const name of await readdir(dir)) {
    if (!/\.(m?js)$/.test(name)) continue;
    const checked = spawnSync(process.execPath, ['--check', `${dir}/${name}`], {
      stdio: 'inherit',
    });
    if (checked.status !== 0) process.exit(checked.status || 1);
  }
}
console.log('JavaScript syntax checks passed');
