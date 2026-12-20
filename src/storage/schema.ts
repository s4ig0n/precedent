export interface Migration {
  name: string;
  statement: string;
}

/**
 * Applied in order, once per installation. Never edit or reorder an entry that has been deployed:
 * add a new one. Each statement must be safe to repeat, because a run can fail after the DDL
 * succeeds and before it is recorded.
 */
export const MIGRATIONS: readonly Migration[] = [
  {
    name: 'v001_create_decisions',
    statement: `CREATE TABLE IF NOT EXISTS decisions (
      id CHAR(64) NOT NULL PRIMARY KEY,
      statement TEXT NOT NULL,
      rationale TEXT NOT NULL,
      owner VARCHAR(128) NULL,
      decided_on DATE NOT NULL,
      scope_tags TEXT NOT NULL,
      status VARCHAR(16) NOT NULL,
      source_url VARCHAR(2048) NOT NULL,
      source_type VARCHAR(32) NOT NULL,
      supersedes CHAR(64) NULL,
      document_key VARCHAR(191) NOT NULL,
      source_key VARCHAR(191) NOT NULL,
      anchor_hash CHAR(64) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_decisions_status_date (status, decided_on),
      INDEX idx_decisions_document (document_key)
    )`,
  },
  {
    name: 'v002_create_processed_documents',
    statement: `CREATE TABLE IF NOT EXISTS processed_documents (
      document_key VARCHAR(191) NOT NULL PRIMARY KEY,
      content_hash CHAR(64) NOT NULL,
      processed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
  },
  {
    name: 'v003_add_source_title',
    statement: `ALTER TABLE decisions ADD COLUMN IF NOT EXISTS source_title VARCHAR(512) NOT NULL DEFAULT ''`,
  },
];
