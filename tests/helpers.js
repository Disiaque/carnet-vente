import { migrate, openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

export const PASSWORD = 'secret-de-test';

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

/** App sur une base en mémoire + client HTTP authentifié. */
export async function setup() {
  const db = await openDb({ url: ':memory:' });
  await migrate(db);
  const app = createApp({ db, password: PASSWORD, secret: 'secret-de-session-de-test' });
  let cookie = '';
  const request = async (method, path, body) => {
    const res = await app.request('/api' + path, {
      method,
      headers: {
        Origin: 'http://localhost', // comme un navigateur sur la même origine
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json(), headers: res.headers };
  };
  const login = async (password = PASSWORD) => {
    const res = await request('POST', '/login', { password });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return res;
  };
  return { db, app, request, login };
}
