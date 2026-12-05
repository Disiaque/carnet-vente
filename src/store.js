// Accès aux données : traduit l'état de l'app ({sales, stock, notes, fees, …}) en lignes SQL.
import { SETTINGS_KEYS, normalizeState } from '../public/validate.js';

// Liste blanche : le nom de table est inséré tel quel dans le SQL.
const TABLES = new Set(['sales', 'stock']);
const table = (name) => {
  if (!TABLES.has(name)) throw new Error(`Table inconnue : ${name}`);
  return name;
};

export function createStore(db) {
  const upsert = (name, row) => ({
    sql: `INSERT INTO ${table(name)} (id, date, data) VALUES (?, ?, ?)
          ON CONFLICT (id) DO UPDATE SET date = excluded.date, data = excluded.data,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    args: [row.id, row.date, JSON.stringify(row)],
  });
  const metaUpsert = (key, value) => ({
    sql: 'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    args: [key, JSON.stringify(value)],
  });

  return {
    async getState() {
      const [sales, stock, meta] = await db.batch(
        [
          'SELECT data FROM sales ORDER BY date, id',
          'SELECT data FROM stock ORDER BY date, id',
          'SELECT key, value FROM meta',
        ],
        'read',
      );
      // normalizeState complète les réglages absents avec les valeurs par défaut.
      return normalizeState({
        sales: sales.rows.map((r) => JSON.parse(r.data)),
        stock: stock.rows.map((r) => JSON.parse(r.data)),
        ...Object.fromEntries(meta.rows.map((r) => [r.key, JSON.parse(r.value)])),
      });
    },
    async put(name, row) {
      await db.execute(upsert(name, row));
    },
    async remove(name, id) {
      await db.execute({ sql: `DELETE FROM ${table(name)} WHERE id = ?`, args: [id] });
    },
    async putMeta(meta) {
      const stmts = Object.entries(meta).map(([k, v]) => metaUpsert(k, v));
      if (stmts.length) await db.batch(stmts, 'write');
    },
    /** Remplace tout le carnet, de façon atomique. */
    async replaceAll(state) {
      await db.batch(
        [
          'DELETE FROM sales',
          'DELETE FROM stock',
          'DELETE FROM meta',
          ...state.sales.map((s) => upsert('sales', s)),
          ...state.stock.map((k) => upsert('stock', k)),
          ...SETTINGS_KEYS.map((k) => metaUpsert(k, state[k])),
        ],
        'write',
      );
    },
  };
}
