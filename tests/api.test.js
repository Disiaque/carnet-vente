import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrate, openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { blob, key, salt, setup, wrapped } from './helpers.js';

test('health est public', async () => {
  const { client } = await setup();
  assert.equal((await client().request('GET', '/health')).status, 200);
});

test('serveur non configuré : 503 sauf health', async () => {
  const db = await openDb({ url: ':memory:' });
  await migrate(db);
  const app = createApp({ db });
  assert.equal((await app.request('/api/health')).status, 200);
  assert.equal((await app.request('/api/state')).status, 503);
});

test('les données exigent une session', async () => {
  const { client } = await setup();
  const { request } = client();
  assert.equal((await request('GET', '/state')).status, 401);
  assert.equal((await request('PUT', '/sales/1', { blob: blob() })).status, 401);
});

test('cookie de session inventé refusé', async () => {
  const { app } = await setup();
  const res = await app.request('/api/state', { headers: { Cookie: 'carnet_session=abc' } });
  assert.equal(res.status, 401);
});

test('prelogin : sel réel, ou sel factice stable pour un e-mail inconnu', async () => {
  const { client, users } = await setup();
  const s = salt();
  await users.create({ email: 'a@x.fr', role: 'vendeur', salt: s, authKey: key() });
  const { request } = client();
  assert.equal((await request('POST', '/auth/prelogin', { email: ' A@x.fr ' })).body.salt, s);
  const fake1 = (await request('POST', '/auth/prelogin', { email: 'inconnu@x.fr' })).body.salt;
  const fake2 = (await request('POST', '/auth/prelogin', { email: 'inconnu@x.fr' })).body.salt;
  assert.equal(fake1, fake2);
  assert.equal(Buffer.from(fake1, 'base64').length, 16);
});

test('mauvaise clé refusée, puis limitation après 5 échecs', async () => {
  const { client, account } = await setup();
  const a = await account('a@x.fr');
  const c = client();
  for (let i = 0; i < 5; i++) assert.equal((await c.login('a@x.fr', key())).status, 401);
  assert.equal((await c.login('a@x.fr', a.authKey)).status, 429);
});

test('enregistrements chiffrés : écriture, lecture, suppression', async () => {
  const { account } = await setup();
  const { request } = await account('a@x.fr');
  const b1 = blob();
  const b2 = blob();
  assert.equal((await request('PUT', '/sales/17', { blob: b1 })).status, 200);
  assert.equal((await request('PUT', '/stock/18', { blob: b2 })).status, 200);
  assert.equal((await request('PUT', '/meta', { blob: b1 })).status, 200);
  assert.deepEqual((await request('GET', '/state')).body, {
    sales: [{ id: 17, blob: b1 }],
    stock: [{ id: 18, blob: b2 }],
    meta: b1,
  });
  assert.equal((await request('DELETE', '/sales/17')).status, 200);
  assert.deepEqual((await request('GET', '/state')).body.sales, []);
});

test('enveloppe invalide refusée', async () => {
  const { account } = await setup();
  const { request } = await account('a@x.fr');
  assert.equal((await request('PUT', '/sales/1', { blob: 'pas du base64 !' })).status, 400);
  assert.equal((await request('PUT', '/sales/0', { blob: blob() })).status, 400);
  assert.equal((await request('PUT', '/sales/1', { vente: 3 })).status, 400);
  assert.equal((await request('PUT', '/meta', {})).status, 400);
});

test('isolation : un vendeur ne voit ni ne touche les données d’un autre', async () => {
  const { account } = await setup();
  const a = await account('a@x.fr');
  const b = await account('b@x.fr');
  await a.request('PUT', '/sales/1', { blob: blob() });
  assert.deepEqual((await b.request('GET', '/state')).body.sales, []);
  await b.request('DELETE', '/sales/1');
  await b.request('POST', '/import', { sales: [], stock: [], meta: null });
  assert.equal((await a.request('GET', '/state')).body.sales.length, 1);
});

test('import remplace tout le carnet ; import invalide refusé', async () => {
  const { account } = await setup();
  const { request } = await account('a@x.fr');
  await request('PUT', '/sales/42', { blob: blob() });
  const m = blob();
  const res = await request('POST', '/import', {
    sales: [
      { id: 1, blob: blob() },
      { id: 2, blob: blob() },
    ],
    stock: [{ id: 3, blob: blob() }],
    meta: m,
  });
  assert.deepEqual(res.body, { ok: true, sales: 2, stock: 1 });
  let state = (await request('GET', '/state')).body;
  assert.deepEqual(
    state.sales.map((s) => s.id),
    [1, 2],
  );
  assert.equal(state.meta, m);
  const dup = {
    sales: [
      { id: 1, blob: blob() },
      { id: 1, blob: blob() },
    ],
    stock: [],
    meta: null,
  };
  assert.equal((await request('POST', '/import', dup)).status, 400);
  state = (await request('GET', '/state')).body;
  assert.equal(state.sales.length, 2);
});

test('première connexion : données bloquées tant que le compte n’est pas configuré', async () => {
  const { account } = await setup();
  const a = await account('a@x.fr', { setupDone: false });
  const me = (await a.request('GET', '/auth/me')).body;
  assert.equal(me.mustSetup, true);
  assert.equal(me.wrappedDekPwd, null);
  const blocked = await a.request('GET', '/state');
  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.code, 'setup');
  const done = {
    salt: salt(),
    authKey: key(),
    recAuth: key(),
    wrappedDekPwd: wrapped(),
    wrappedDekRec: wrapped(),
  };
  assert.equal((await a.request('POST', '/auth/setup', { ...done, salt: 'x' })).status, 400);
  assert.equal((await a.request('POST', '/auth/setup', done)).status, 200);
  assert.equal((await a.request('GET', '/state')).status, 200);
  assert.equal((await a.request('POST', '/auth/setup', done)).status, 409);
});

test('changement de mot de passe : ancien requis, autres sessions fermées', async () => {
  const { account, client } = await setup();
  const a = await account('a@x.fr');
  const other = client('198.51.100.7');
  await other.login('a@x.fr', a.authKey);
  const next = { salt: salt(), authKey: key(), wrappedDekPwd: wrapped() };
  const wrong = await a.request('POST', '/auth/password', { ...next, oldAuthKey: key() });
  assert.equal(wrong.status, 401);
  const ok = await a.request('POST', '/auth/password', { ...next, oldAuthKey: a.authKey });
  assert.equal(ok.status, 200);
  assert.equal((await a.request('GET', '/state')).status, 200);
  assert.equal((await other.request('GET', '/state')).status, 401);
  assert.equal((await client().login('a@x.fr', a.authKey)).status, 401);
  const me = (await a.request('GET', '/auth/me')).body;
  assert.equal(me.wrappedDekPwd, next.wrappedDekPwd);
});

test('nouvelle clé de secours : mot de passe requis', async () => {
  const { account } = await setup();
  const a = await account('a@x.fr');
  const body = { recAuth: key(), wrappedDekRec: wrapped() };
  assert.equal(
    (await a.request('POST', '/auth/recovery-key', { ...body, authKey: key() })).status,
    401,
  );
  assert.equal(
    (await a.request('POST', '/auth/recovery-key', { ...body, authKey: a.authKey })).status,
    200,
  );
});

test('récupération par la clé de secours', async () => {
  const { account, client } = await setup();
  const a = await account('a@x.fr');
  const c = client('198.51.100.9');
  const bad = await c.request('POST', '/auth/recover/unlock', { email: 'a@x.fr', recAuth: key() });
  assert.equal(bad.status, 401);
  const unlock = await c.request('POST', '/auth/recover/unlock', {
    email: 'a@x.fr',
    recAuth: a.recAuth,
  });
  assert.equal(unlock.status, 200);
  assert.equal(Buffer.from(unlock.body.wrappedDekRec, 'base64').length, 60);
  const next = { salt: salt(), authKey: key(), wrappedDekPwd: wrapped() };
  const finish = await c.request('POST', '/auth/recover/finish', {
    email: 'a@x.fr',
    recAuth: a.recAuth,
    ...next,
  });
  assert.equal(finish.status, 200);
  assert.equal((await a.request('GET', '/state')).status, 401); // ancienne session fermée
  assert.equal((await c.login('a@x.fr', next.authKey)).status, 200);
});

test('admin : pas d’accès aux données, vendeur : pas d’accès admin', async () => {
  const { account } = await setup();
  const admin = await account('admin@x.fr', { role: 'admin' });
  const v = await account('v@x.fr');
  const res = await admin.request('GET', '/state');
  assert.equal(res.status, 403);
  assert.equal(res.body.code, 'admin');
  assert.equal((await admin.request('PUT', '/sales/1', { blob: blob() })).status, 403);
  assert.equal((await v.request('GET', '/admin/users')).status, 403);
});

test('admin : création, liste sans secrets, doublon refusé', async () => {
  const { account, client } = await setup();
  const admin = await account('admin@x.fr', { role: 'admin' });
  const authKey = key();
  const created = await admin.request('POST', '/admin/users', {
    email: 'Nouveau@x.fr',
    salt: salt(),
    authKey,
  });
  assert.equal(created.status, 201);
  const again = await admin.request('POST', '/admin/users', {
    email: 'nouveau@x.fr',
    salt: salt(),
    authKey: key(),
  });
  assert.equal(again.status, 409);
  const list = (await admin.request('GET', '/admin/users')).body;
  const user = list.find((u) => u.email === 'nouveau@x.fr');
  assert.deepEqual(Object.keys(user).sort(), [
    'createdAt',
    'email',
    'id',
    'mustSetup',
    'role',
    'status',
  ]);
  assert.equal(user.mustSetup, true);
  const login = await client().login('nouveau@x.fr', authKey);
  assert.equal(login.status, 200);
  assert.equal(login.body.mustSetup, true);
});

test('admin : suspendre ferme les sessions, réactiver rouvre l’accès', async () => {
  const { account, client } = await setup();
  const admin = await account('admin@x.fr', { role: 'admin' });
  const v = await account('v@x.fr');
  assert.equal((await admin.request('POST', `/admin/users/${v.id}/suspend`)).status, 200);
  assert.equal((await v.request('GET', '/state')).status, 401);
  assert.equal((await client().login('v@x.fr', v.authKey)).status, 403);
  assert.equal((await admin.request('POST', `/admin/users/${v.id}/reactivate`)).status, 200);
  assert.equal((await client().login('v@x.fr', v.authKey)).status, 200);
});

test('admin : réinitialiser efface le carnet et impose une nouvelle configuration', async () => {
  const { account, client } = await setup();
  const admin = await account('admin@x.fr', { role: 'admin' });
  const v = await account('v@x.fr');
  await v.request('PUT', '/sales/1', { blob: blob() });
  const temp = key();
  const res = await admin.request('POST', `/admin/users/${v.id}/reset`, {
    salt: salt(),
    authKey: temp,
  });
  assert.equal(res.status, 200);
  assert.equal((await v.request('GET', '/state')).status, 401);
  const c = client();
  assert.equal((await c.login('v@x.fr', temp)).body.mustSetup, true);
  assert.equal(
    (await c.request('POST', '/auth/recover/unlock', { email: 'v@x.fr', recAuth: v.recAuth }))
      .status,
    401,
  );
  await c.request('POST', '/auth/setup', {
    salt: salt(),
    authKey: key(),
    recAuth: key(),
    wrappedDekPwd: wrapped(),
    wrappedDekRec: wrapped(),
  });
  assert.deepEqual((await c.request('GET', '/state')).body.sales, []);
});

test('admin : supprimer efface compte et données ; un admin n’est pas une cible', async () => {
  const { account, db } = await setup();
  const admin = await account('admin@x.fr', { role: 'admin' });
  const v = await account('v@x.fr');
  await v.request('PUT', '/sales/1', { blob: blob() });
  assert.equal((await admin.request('DELETE', `/admin/users/${admin.id}`)).status, 404);
  assert.equal((await admin.request('POST', `/admin/users/${admin.id}/suspend`)).status, 404);
  assert.equal((await admin.request('DELETE', `/admin/users/${v.id}`)).status, 200);
  assert.equal((await v.request('GET', '/state')).status, 401);
  const left = await db.execute('SELECT COUNT(*) AS n FROM records');
  assert.equal(Number(left.rows[0].n), 0);
});

test('requête cross-site de type formulaire bloquée (CSRF)', async () => {
  const { app } = await setup();
  const res = await app.request('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Origin: 'https://evil.example',
    },
    body: 'email=x',
  });
  assert.equal(res.status, 403);
});

test('déconnexion : la session est supprimée en base', async () => {
  const { account } = await setup();
  const a = await account('a@x.fr');
  assert.equal((await a.request('POST', '/auth/logout')).status, 200);
  assert.equal((await a.request('GET', '/state')).status, 401);
});

test('limitation : des tentatives parallèles ne dépassent pas le seuil', async () => {
  const { client, account } = await setup();
  const a = await account('a@x.fr');
  const c = client('198.51.100.20');
  const results = await Promise.all(
    Array.from({ length: 12 }, () => c.login('a@x.fr', key()).then((r) => r.status)),
  );
  assert.equal(results.filter((s) => s === 401).length, 5);
  assert.equal(results.filter((s) => s === 429).length, 7);
  assert.equal((await client('198.51.100.21').login('a@x.fr', a.authKey)).status, 429);
});

test('e-mail invalide refusé avant toute écriture de tentative', async () => {
  const { client, db } = await setup();
  const { request } = client();
  const long = 'x'.repeat(10_000) + '@x.fr';
  assert.equal((await request('POST', '/auth/login', { email: long, authKey: key() })).status, 400);
  assert.equal(
    (await request('POST', '/auth/recover/unlock', { email: 'pas-un-email', recAuth: key() }))
      .status,
    400,
  );
  const n = await db.execute('SELECT COUNT(*) AS n FROM login_attempts');
  assert.equal(Number(n.rows[0].n), 0);
});

test('première connexion : les sessions ouvertes avec le mot de passe provisoire sont fermées', async () => {
  const { account, client } = await setup();
  const a = await account('a@x.fr', { setupDone: false });
  const intrus = client('198.51.100.30');
  await intrus.login('a@x.fr', a.authKey);
  const done = {
    salt: salt(),
    authKey: key(),
    recAuth: key(),
    wrappedDekPwd: wrapped(),
    wrappedDekRec: wrapped(),
  };
  assert.equal((await a.request('POST', '/auth/setup', done)).status, 200);
  assert.equal((await intrus.request('GET', '/state')).status, 401);
  assert.equal((await a.request('GET', '/state')).status, 200);
});

test('me expose la date de configuration, effacée par une réinitialisation', async () => {
  const { account, db } = await setup();
  const admin = await account('admin@x.fr', { role: 'admin' });
  const v = await account('v@x.fr');
  assert.match((await v.request('GET', '/auth/me')).body.setupAt, /^\d{4}-\d\d-\d\dT/);
  await admin.request('POST', `/admin/users/${v.id}/reset`, { salt: salt(), authKey: key() });
  const row = await db.execute({ sql: 'SELECT setup_at FROM users WHERE id = ?', args: [v.id] });
  assert.equal(row.rows[0].setup_at, null);
});

test('quota : import trop gros refusé ; nouvel enregistrement refusé quand le carnet est plein', async () => {
  const { account, db } = await setup();
  const a = await account('a@x.fr');
  const many = Array.from({ length: 50_001 }, (_, i) => ({ id: i + 1, blob: 'QQ==' }));
  assert.equal(
    (await a.request('POST', '/import', { sales: many, stock: [], meta: null })).status,
    413,
  );
  await db.execute({
    sql: `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 50000)
          INSERT INTO records (user_id, kind, id, blob) SELECT ?, 'sale', i, 'QQ==' FROM n`,
    args: [a.id],
  });
  assert.equal((await a.request('PUT', '/sales/50001', { blob: blob() })).status, 413);
  assert.equal((await a.request('PUT', '/sales/7', { blob: blob() })).status, 200); // mise à jour
});

test('quota en taille : blob trop gros refusé ; carnet plein en octets refusé', async () => {
  const { account, db } = await setup();
  const a = await account('a@x.fr');
  const big = 'A'.repeat(64 * 1024 + 4);
  assert.equal((await a.request('PUT', '/sales/1', { blob: big })).status, 400);
  assert.equal((await a.request('PUT', '/meta', { blob: big })).status, 200); // notes : 1,5 Mo
  const chunk = 'A'.repeat(1024 * 1024);
  await db.execute({
    sql: `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 32)
          INSERT INTO records (user_id, kind, id, blob) SELECT ?, 'stock', i, ? FROM n`,
    args: [a.id, chunk],
  });
  assert.equal((await a.request('PUT', '/sales/2', { blob: blob() })).status, 413);
  assert.equal((await a.request('DELETE', '/stock/1')).status, 200); // libérer reste possible
  assert.equal((await a.request('PUT', '/sales/2', { blob: blob() })).status, 200);
});
