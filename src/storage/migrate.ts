import { Queue } from '@forge/events';
import { migrationRunner } from '@forge/sql';
import { MIGRATIONS } from './schema';

const RETRY_WINDOW_MS = 60_000;
const RETRY_DELAY_MS = 2_000;

for (const { name, statement } of MIGRATIONS) {
  migrationRunner.enqueue(name, statement);
}

/**
 * Brings the schema up to date. Retries briefly because the database may still be provisioning just
 * after an install, then throws so that the queue retries later.
 */
export async function runMigrations(): Promise<void> {
  const deadline = Date.now() + RETRY_WINDOW_MS;
  for (;;) {
    try {
      const applied = await migrationRunner.run();
      console.log(`Migrations applied: ${applied.join(', ') || 'none pending'}`);
      return;
    } catch (error) {
      if (Date.now() + RETRY_DELAY_MS >= deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
}

/** Install and upgrade trigger: hands the work to a consumer, which is allowed to run for longer. */
export async function enqueueMigrations(): Promise<void> {
  await new Queue({ key: 'schema-migrations' }).push({ body: {} });
}
