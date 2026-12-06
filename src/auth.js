import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';

// Sessions en base (ADR-0012) : le cookie porte un jeton aléatoire, la table sessions
// son empreinte. Supprimer la ligne révoque la session immédiatement.

const COOKIE = 'carnet_session';
const MAX_AGE = 90 * 24 * 3600; // 90 jours
const WINDOW = 15 * 60 * 1000; // fenêtre de la limitation des tentatives
const MAX_PER_EMAIL = 5;
const MAX_PER_IP = 30;

export const sha256 = (value) => createHash('sha256').update(String(value)).digest('hex');

/** Compare en temps constant l'empreinte d'un secret reçu à celle stockée. */
export const hashMatches = (given, storedHash) =>
  typeof given === 'string' &&
  typeof storedHash === 'string' &&
  timingSafeEqual(Buffer.from(sha256(given), 'hex'), Buffer.from(storedHash, 'hex'));

/** Sel factice et stable pour un e-mail inconnu : ne révèle pas quels comptes existent. */
export const fakeSalt = (secret, email) =>
  createHmac('sha256', secret).update(`salt:${email}`).digest().subarray(0, 16).toString('base64');

const isHttps = (c) =>
  c.req.header('x-forwarded-proto') === 'https' || new URL(c.req.url).protocol === 'https:';

export function createSessions(db) {
  return {
    async open(c, userId) {
      const token = randomBytes(32).toString('base64url');
      const now = Date.now();
      await db.batch(
        [
          { sql: 'DELETE FROM sessions WHERE expires_at < ?', args: [now] },
          {
            sql: 'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)',
            args: [sha256(token), userId, now + MAX_AGE * 1000],
          },
        ],
        'write',
      );
      setCookie(c, COOKIE, token, {
        path: '/',
        httpOnly: true,
        secure: isHttps(c),
        sameSite: 'Lax',
        maxAge: MAX_AGE,
      });
    },

    /** Utilisateur actif de la session courante, ou null. */
    async current(c) {
      const token = getCookie(c, COOKIE);
      if (!token) return null;
      const tokenHash = sha256(token);
      const { rows } = await db.execute({
        sql: `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
              WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'actif'`,
        args: [tokenHash, Date.now()],
      });
      return rows[0] ? { ...rows[0], tokenHash } : null;
    },

    async close(c) {
      const token = getCookie(c, COOKIE);
      if (token)
        await db.execute({
          sql: 'DELETE FROM sessions WHERE token_hash = ?',
          args: [sha256(token)],
        });
      deleteCookie(c, COOKIE, { path: '/', secure: isHttps(c) });
    },

    /** Révoque les sessions d'un utilisateur, sauf éventuellement la session courante. */
    async revoke(userId, exceptTokenHash = '') {
      await db.execute({
        sql: 'DELETE FROM sessions WHERE user_id = ? AND token_hash != ?',
        args: [userId, exceptTokenHash],
      });
    },
  };
}

/** Limitation des tentatives (connexion, récupération), stockée en base pour Vercel. */
export function createLimiter(db) {
  const keys = (c, email) => {
    const ip = (c.req.header('x-forwarded-for') || '').split(',')[0].trim() || 'local';
    return [`email:${email}`, `ip:${ip}`];
  };
  return {
    /**
     * Compte la tentative puis vérifie le seuil, dans une même transaction : des requêtes
     * parallèles ne peuvent pas passer toutes avant le premier enregistrement.
     * Renvoie true si la limite est dépassée.
     */
    async attempt(c, email) {
      const now = Date.now();
      const [ek, ik] = keys(c, email);
      const insert = (key) => ({
        sql: 'INSERT INTO login_attempts (key, at) VALUES (?, ?)',
        args: [key, now],
      });
      const res = await db.batch(
        [
          { sql: 'DELETE FROM login_attempts WHERE at < ?', args: [now - WINDOW] },
          insert(ek),
          insert(ik),
          {
            sql: `SELECT SUM(key = ?) AS e, SUM(key = ?) AS i FROM login_attempts
                  WHERE key IN (?, ?)`,
            args: [ek, ik, ek, ik],
          },
        ],
        'write',
      );
      const { e, i } = res[3].rows[0];
      return Number(e) > MAX_PER_EMAIL || Number(i) > MAX_PER_IP;
    },
    /** Succès : les échecs de cet e-mail sont oubliés. */
    async succeed(c, email) {
      await db.execute({
        sql: 'DELETE FROM login_attempts WHERE key = ?',
        args: [keys(c, email)[0]],
      });
    },
  };
}
