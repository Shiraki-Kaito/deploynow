import test from 'node:test';
import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import { databaseTlsOptions } from '../src/server/database-tls.js';

test('Supabaseプーラーは公式CAとホスト名を検証しURL設定で上書きしない', () => {
  const options = databaseTlsOptions(
    'postgresql://owner:password@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=verify-full',
  );
  assert.equal(options.ssl.rejectUnauthorized, true);
  assert.equal(new URL(options.connectionString).searchParams.has('sslmode'), false);
  const cert = new X509Certificate(options.ssl.ca);
  assert.equal(cert.ca, true);
  assert.ok(Date.parse(cert.validTo) > Date.now());
  assert.equal(new URL(options.connectionString).password, 'password');
});
test('他サービスや似た名前のホストにはSupabase専用CAを適用しない', () => {
  for (const host of ['localhost', 'pooler.supabase.com.example.com']) {
    const url = `postgresql://owner@${host}/postgres?sslmode=verify-full`;
    assert.deepEqual(databaseTlsOptions(url), { connectionString: url });
  }
});
