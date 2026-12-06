import { migrate, openDb } from '../src/db.js';
import { randomBytes } from 'node:crypto';
import { createApp } from '../src/app.js';
import { createUsers } from '../src/users.js';

export const sale = (over = {}) => ({
  id: 1700000000000,
  date: '2025-03-14',
  site: 'eBay',
  piece: '2 € BE Monaco 2025',
  quality: 'BE',
  nom: 'Jean',
  pays: 'France',
  suivi: '',
  achat: 15,
  port: 1.5,
  vente: 40,
  statut: 'À expédier',
  virmt: '',
  fdp: 2,
  stk: '',
  lot: '0',
  qte: 1,
  ...over,
});

export const stockItem = (over = {}) => ({
  id: 1700000000001,
  date: '2025-03-01',
  piece: 'Lot 2 € BU 2024',
  qte: 10,
  prix: 30,
  mixed: false,
  ...over,
});

const b64 = (n) => randomBytes(n).toString('base64');
export const key = () => b64(32); // authKey, recAuth
export const salt = () => b64(16);
export const wrapped = () => b64(60);
export const blob = (n = 48) => b64(n);

/** App sur une base en mémoire ; client() crée un « navigateur » avec son cookie. */
export async function setup() {
  const db = await openDb({ url: ':memory:' });
  await migrate(db);
  const app = createApp({ db, secret: 'secret-de-session-de-test' });
  const users = createUsers(db);

  const client = (ip = '203.0.113.1') => {
    let cookie = '';
    const request = async (method, path, body) => {
      const res = await app.request('/api' + path, {
        method,
        headers: {
          Origin: 'http://localhost', // comme un navigateur sur la même origine
          'X-Forwarded-For': ip,
          ...(cookie ? { Cookie: cookie } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      return { status: res.status, body: await res.json() };
    };
    const login = (email, authKey) => request('POST', '/auth/login', { email, authKey });
    return { request, login };
  };

  /** Crée un compte (vendeur configuré par défaut) et renvoie un client connecté. */
  const account = async (email, { role = 'vendeur', setupDone = true } = {}) => {
    const authKey = key();
    const id = await users.create({ email, role, salt: salt(), authKey });
    const recAuth = key();
    if (role === 'vendeur' && setupDone)
      await users.completeSetup(id, {
        salt: salt(),
        authKey,
        wrappedDekPwd: wrapped(),
        wrappedDekRec: wrapped(),
        recAuth,
      });
    const c = client();
    const res = await c.login(email, authKey);
    if (res.status !== 200) throw new Error(`login ${email} : ${res.status}`);
    return { ...c, id, email, authKey, recAuth };
  };

  return { app, db, users, client, account };
}
