// Importe une sauvegarde JSON exportée depuis l'app (onglet Bilan) dans la base.
// Usage : npm run db:import -- chemin/vers/sauvegarde.json
import { readFile } from 'node:fs/promises';
import { readBackup } from '../public/validate.js';
import { migrate, openDb } from '../src/db.js';
import { createStore } from '../src/store.js';

const file = process.argv[2];
if (!file) {
  console.error('Usage : npm run db:import -- sauvegarde.json');
  process.exit(1);
}
const state = readBackup(await readFile(file, 'utf8'));
const db = await openDb();
await migrate(db);
await createStore(db).replaceAll(state);
console.log(
  `Import terminé : ${state.sales.length} vente(s), ${state.stock.length} achat(s) en stock.`,
);
