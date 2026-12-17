import { sql, type UpdateQueryResponse } from '@forge/sql';

export type SqlParam = string | number | null;

/** The slice of a SQL client the store needs, so tests can run against a real database. */
export interface SqlExecutor {
  query<Row>(statement: string, params?: SqlParam[]): Promise<Row[]>;
  /** Runs a write and returns the number of affected rows. */
  run(statement: string, params?: SqlParam[]): Promise<number>;
}

export const forgeSqlExecutor: SqlExecutor = {
  async query<Row>(statement: string, params: SqlParam[] = []): Promise<Row[]> {
    const result = await sql
      .prepare<Row>(statement)
      .bindParams(...params)
      .execute();
    return result.rows as Row[];
  },

  async run(statement: string, params: SqlParam[] = []): Promise<number> {
    const result = await sql
      .prepare<UpdateQueryResponse>(statement)
      .bindParams(...params)
      .execute();
    return (result.rows).affectedRows;
  },
};
