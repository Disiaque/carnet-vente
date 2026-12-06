// Accès aux données : enregistrements chiffrés (ADR-0013), toujours filtrés par
// utilisateur. Le serveur ne voit que des blobs opaques. Le type (sale, stock, meta)
// ne vient jamais du client ; la colonne kind a un CHECK.

import { NOW } from './db.js';

const META_ID = 0;
/** Quota par compte (nombre et taille des blobs) : borne ce qu'un compte, ou une session volée, peut occuper. */
export const MAX_RECORDS = 50_000;
export const MAX_BYTES = 32 * 1024 * 1024;

export function createStore(db) {
  const upsert = (userId, k, id, blob) => ({
    sql: `INSERT INTO records (user_id, kind, id, blob) VALUES (?, ?, ?, ?)
          ON CONFLICT (user_id, kind, id) DO UPDATE SET blob = excluded.blob, updated_at = ${NOW}`,
    args: [userId, k, id, blob],
  });

  return {
    async getState(userId) {
      const { rows } = await db.execute({
        sql: 'SELECT kind, id, blob FROM records WHERE user_id = ? ORDER BY kind, id',
        args: [userId],
      });
      const state = { sales: [], stock: [], meta: null };
      for (const r of rows) {
        if (r.kind === 'meta') state.meta = r.blob;
        else state[r.kind === 'sale' ? 'sales' : 'stock'].push({ id: Number(r.id), blob: r.blob });
      }
      return state;
    },
    /** Vrai si écrire ce blob (ajout ou remplacement) dépasserait le quota du compte. */
    async isFull(userId, k, id, blob) {
      const { rows } = await db.execute({
        sql: `SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(blob)), 0) AS bytes,
                COALESCE(SUM(CASE WHEN kind = ? AND id = ? THEN LENGTH(blob) END), -1) AS here
              FROM records WHERE user_id = ?`,
        args: [k, id ?? META_ID, userId],
      });
      const { n, bytes, here } = rows[0];
      const exists = Number(here) >= 0;
      const count = Number(n) + (exists ? 0 : 1);
      const size = Number(bytes) - (exists ? Number(here) : 0) + blob.length;
      return count > MAX_RECORDS || size > MAX_BYTES;
    },
    /** Écrit un enregistrement ; la méta n'a pas d'id (id fixe). */
    async put(userId, k, id, blob) {
      await db.execute(upsert(userId, k, id ?? META_ID, blob));
    },
    async remove(userId, k, id) {
      await db.execute({
        sql: 'DELETE FROM records WHERE user_id = ? AND kind = ? AND id = ?',
        args: [userId, k, id],
      });
    },
    /** Remplace tout le carnet de l'utilisateur, de façon atomique. */
    async replaceAll(userId, { sales, stock, meta }) {
      await db.batch(
        [
          { sql: 'DELETE FROM records WHERE user_id = ?', args: [userId] },
          ...sales.map((r) => upsert(userId, 'sale', r.id, r.blob)),
          ...stock.map((r) => upsert(userId, 'stock', r.id, r.blob)),
          ...(meta ? [upsert(userId, 'meta', META_ID, meta)] : []),
        ],
        'write',
      );
    },
  };
}
