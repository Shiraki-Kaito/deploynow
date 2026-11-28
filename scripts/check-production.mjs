import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

// NODE_ENVがホストから渡されなくても、本番ビルドはDBなしで保存してはいけない。
const environment = { ...process.env, HOST: '127.0.0.1', PORT: '8005' };
delete environment.NODE_ENV;
delete environment.DATABASE_URL;
delete environment.ALLOW_LOCAL_STORE;
const server = spawn(process.execPath, ['dist/server/entry.mjs'], {
  env: environment,
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
});
try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error('テスト用サーバーの起動がタイムアウトしました。')),
      15000,
    );
    server.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    server.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`サーバーが終了しました: ${code}`));
    });
    server.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('Server listening')) {
        clearTimeout(timeout);
        resolve();
      }
    });
  });
  const origin = 'http://127.0.0.1:8005';
  const response = await fetch(origin + '/api/session', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(response.status, 503, '本番ではDB未設定を拒否する');
  assert.equal(
    response.headers.get('set-cookie'),
    null,
    '保存できなかった所有者Cookieは発行しない',
  );
  console.log('本番ビルドでDB未設定時の保存拒否を確認しました。');
} finally {
  server.kill();
}
