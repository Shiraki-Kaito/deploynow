import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

let queue = Promise.resolve();
let pool;
const DATA_FILE = path.resolve(process.env.OCEAN_DATA_FILE || 'data/ocean.json');
export function storageKind() {
  return process.env.DATABASE_URL ? 'postgres' : 'file';
}
async function database() {
  if (pool) return pool;
  const next = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 10000,
  });
  await next.query(
    'CREATE TABLE IF NOT EXISTS ocean_state (id integer PRIMARY KEY CHECK (id=1), payload jsonb NOT NULL)',
  );
  await next.query(
    'INSERT INTO ocean_state (id,payload) VALUES (1,\'{"owners":{}}\'::jsonb) ON CONFLICT DO NOTHING',
  );
  pool = next;
  return pool;
}
// 更新を一つのトランザクションにする。朝の試作向けに人数を制限し、無制限に全件走査しない。
export function transact(change) {
  const operation = queue.then(async () => {
    if (process.env.DATABASE_URL) {
      const connection = await (await database()).connect();
      try {
        await connection.query('BEGIN');
        const { rows } = await connection.query(
          'SELECT payload FROM ocean_state WHERE id=1 FOR UPDATE',
        );
        const state = rows[0].payload;
        const result = await change(state);
        await connection.query('UPDATE ocean_state SET payload=$1 WHERE id=1', [state]);
        await connection.query('COMMIT');
        return result;
      } catch (error) {
        await connection.query('ROLLBACK');
        throw error;
      } finally {
        connection.release();
      }
    }
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_LOCAL_STORE !== '1')
      throw new Error('本番の保存先 DATABASE_URL が未設定です。');
    let state;
    try {
      state = JSON.parse(await readFile(DATA_FILE, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      state = { owners: {} };
    }
    const result = await change(state);
    await mkdir(path.dirname(DATA_FILE), { recursive: true });
    const temporary = `${DATA_FILE}.tmp`;
    await writeFile(temporary, JSON.stringify(state), 'utf8');
    await rename(temporary, DATA_FILE);
    return result;
  });
  queue = operation.catch(() => {});
  return operation;
}
