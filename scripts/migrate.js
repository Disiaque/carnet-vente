import { migrate, openDb } from '../src/db.js';

const db = await openDb();
const applied = await migrate(db);
console.log(applied.length ? `Migrations appliquées : ${applied.join(', ')}` : 'Base à jour.');
