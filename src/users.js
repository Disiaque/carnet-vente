// Comptes (ADR-0012). Utilisé par l'API et par le script d'administration.
import { NOW } from './db.js';
import { sha256 } from './auth.js';

export const normalizeEmail = (value) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';
export const isEmail = (email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

/** Vue publique d'un compte (liste admin) : jamais de clé ni d'empreinte. */
const publicUser = (u) => ({
  id: Number(u.id),
  email: u.email,
  role: u.role,
  status: u.status,
  mustSetup: Boolean(u.must_setup),
  createdAt: u.created_at,
});

export function createUsers(db) {
  const one = async (sql, args) => (await db.execute({ sql, args })).rows[0] ?? null;
  const dropSessions = (id) => ({ sql: 'DELETE FROM sessions WHERE user_id = ?', args: [id] });
  const dropRecords = (id) => ({ sql: 'DELETE FROM records WHERE user_id = ?', args: [id] });
  return {
    byEmail: (email) => one('SELECT * FROM users WHERE email = ?', [email]),
    byId: (id) => one('SELECT * FROM users WHERE id = ?', [id]),
    async list() {
      return (await db.execute('SELECT * FROM users ORDER BY role, email')).rows.map(publicUser);
    },
    /** Crée un compte. Un vendeur doit choisir son mot de passe à la 1re connexion. */
    async create({ email, role, salt, authKey }) {
      const res = await db.execute({
        sql: `INSERT INTO users (email, role, salt, auth_hash, must_setup) VALUES (?, ?, ?, ?, ?)
              RETURNING id`,
        args: [email, role, salt, sha256(authKey), role === 'vendeur' ? 1 : 0],
      });
      return Number(res.rows[0].id);
    },
    /** Première connexion : mot de passe définitif, DEK enveloppée deux fois. */
    async completeSetup(id, { salt, authKey, wrappedDekPwd, wrappedDekRec, recAuth }) {
      await db.execute({
        sql: `UPDATE users SET salt = ?, auth_hash = ?, wrapped_dek_pwd = ?, wrapped_dek_rec = ?,
              rec_hash = ?, must_setup = 0, setup_at = ${NOW}, updated_at = ${NOW} WHERE id = ?`,
        args: [salt, sha256(authKey), wrappedDekPwd, wrappedDekRec, sha256(recAuth), id],
      });
    },
    async setPassword(id, { salt, authKey, wrappedDekPwd = null }) {
      await db.execute({
        sql: `UPDATE users SET salt = ?, auth_hash = ?, wrapped_dek_pwd = COALESCE(?, wrapped_dek_pwd),
              updated_at = ${NOW} WHERE id = ?`,
        args: [salt, sha256(authKey), wrappedDekPwd, id],
      });
    },
    async setRecovery(id, { wrappedDekRec, recAuth }) {
      await db.execute({
        sql: `UPDATE users SET wrapped_dek_rec = ?, rec_hash = ?, updated_at = ${NOW} WHERE id = ?`,
        args: [wrappedDekRec, sha256(recAuth), id],
      });
    },
    async setStatus(id, status) {
      await db.batch(
        [
          {
            sql: `UPDATE users SET status = ?, updated_at = ${NOW} WHERE id = ?`,
            args: [status, id],
          },
          ...(status === 'suspendu' ? [dropSessions(id)] : []),
        ],
        'write',
      );
    },
    /** Nouveau mot de passe provisoire : le carnet chiffré devient illisible, on l'efface. */
    async reset(id, { salt, authKey }) {
      await db.batch(
        [
          {
            sql: `UPDATE users SET salt = ?, auth_hash = ?, must_setup = 1, wrapped_dek_pwd = NULL,
                  wrapped_dek_rec = NULL, rec_hash = NULL, setup_at = NULL, updated_at = ${NOW} WHERE id = ?`,
            args: [salt, sha256(authKey), id],
          },
          dropRecords(id),
          dropSessions(id),
        ],
        'write',
      );
    },
    /** Suppression définitive (sans compter sur ON DELETE CASCADE, inactif par défaut). */
    async remove(id) {
      await db.batch(
        [dropRecords(id), dropSessions(id), { sql: 'DELETE FROM users WHERE id = ?', args: [id] }],
        'write',
      );
    },
  };
}
