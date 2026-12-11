import { readdir, readFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
export const DEFAULT_DATABASE_URL = 'file:data/carnet.db';
/** Horodatage ISO en SQL, pour les colonnes created_at / updated_at / setup_at. */
export const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

/**
 * Ouvre la base. En local : fichier SQLite (file:…) ; en production : Turso (libsql://…)
 * avec DATABASE_AUTH_TOKEN. ":memory:" sert aux tests.
 */
export async function openDb({
  url = process.env.DATABASE_URL || DEFAULT_DATABASE_URL,
  authToken = process.env.DATABASE_AUTH_TOKEN,
} = {}) {
  if (url.startsWith('file:')) await mkdir(dirname(url.slice('file:'.length)), { recursive: true });
  return createClient({ url, authToken });
}

/** Applique dans l'ordre les fichiers migrations/NNN_*.sql pas encore joués. */
export async function migrate(db) {
  await db.execute('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY)');
  const done = new Set(
    (await db.execute('SELECT version FROM schema_migrations')).rows.map((r) => r.version),
  );
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  const applied = [];
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(join(MIGRATIONS_DIR, file), 'utf8');
    await db.executeMultiple(
      `BEGIN;\n${sql}\nINSERT INTO schema_migrations (version) VALUES ('${file.replace(/'/g, "''")}');\nCOMMIT;`,
    );
    applied.push(file);
  }
  return applied;
}
