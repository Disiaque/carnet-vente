// Accès aux données : traduit l'état de l'app ({sales, stock, notes, fees, …}) en lignes SQL.

const DEFAULT_META = {
  notes: '',
  fees: { eBay: 0, LBC: 0, Facebook: 0 },
  lastCountry: 'France',
  round: 0,
};
const TABLES = { sales: 'sales', stock: 'stock' };

export function createStore(db) {
  const upsert = (table, row) => ({
    sql: `INSERT INTO ${TABLES[table]} (id, date, data) VALUES (?, ?, ?)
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
      const state = {
        sales: sales.rows.map((r) => JSON.parse(r.data)),
        stock: stock.rows.map((r) => JSON.parse(r.data)),
        ...structuredClone(DEFAULT_META),
      };
      for (const r of meta.rows) if (r.key in DEFAULT_META) state[r.key] = JSON.parse(r.value);
      return state;
    },
    async put(table, row) {
      await db.execute(upsert(table, row));
    },
    async remove(table, id) {
      const res = await db.execute({
        sql: `DELETE FROM ${TABLES[table]} WHERE id = ?`,
        args: [id],
      });
      return res.rowsAffected > 0;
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
          ...Object.keys(DEFAULT_META).map((k) => metaUpsert(k, state[k])),
        ],
        'write',
      );
    },
  };
}
