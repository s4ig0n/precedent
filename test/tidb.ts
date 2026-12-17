import { createConnection, type ResultSetHeader } from 'mysql2/promise';
import type { SqlExecutor, SqlParam } from '../src/storage/executor';
import { MIGRATIONS } from '../src/storage/schema';

// Forge SQL runs on TiDB, so storage tests use a real one (see the README). They are skipped when
// TEST_DATABASE_URL is not set. CI always sets it.
export const databaseUrl = process.env.TEST_DATABASE_URL;

/** Creates an empty, migrated database. Each test file needs its own name, because they run in parallel. */
export async function openDatabase(name: string) {
  const connection = await createConnection({ uri: databaseUrl, dateStrings: true });
  await connection.query(`DROP DATABASE IF EXISTS ${name}`);
  await connection.query(`CREATE DATABASE ${name}`);
  await connection.query(`USE ${name}`);
  for (const { statement } of MIGRATIONS) await connection.query(statement);

  const db: SqlExecutor = {
    async query<Row>(statement: string, params: SqlParam[] = []) {
      const [rows] = await connection.execute(statement, params);
      return rows as Row[];
    },
    async run(statement: string, params: SqlParam[] = []) {
      const [result] = await connection.execute<ResultSetHeader>(statement, params);
      return result.affectedRows;
    },
  };
  return { connection, db };
}
