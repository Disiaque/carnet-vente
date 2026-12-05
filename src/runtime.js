import { migrate, openDb } from './db.js';
import { createApp } from './app.js';

/** Construit l'app à partir des variables d'environnement (base ouverte et migrée). */
export async function createAppFromEnv() {
  const db = await openDb();
  await migrate(db);
  return createApp({
    db,
    password: process.env.APP_PASSWORD,
    secret: process.env.SESSION_SECRET,
  });
}
