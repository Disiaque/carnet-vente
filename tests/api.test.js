import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrate, openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { sale, setup, stockItem } from './helpers.js';

test('health est public', async () => {
  const { request } = await setup();
  assert.equal((await request('GET', '/health')).status, 200);
});

test('les données exigent une session', async () => {
  const { request } = await setup();
  assert.equal((await request('GET', '/state')).status, 401);
  assert.equal((await request('PUT', '/sales/1', sale({ id: 1 }))).status, 401);
});

test('mauvais mot de passe refusé', async () => {
  const { login } = await setup();
  assert.equal((await login('nope')).status, 401);
});

test('cookie de session falsifié refusé', async () => {
  const { app } = await setup();
  const res = await app.request('/api/state', {
    headers: { Cookie: 'carnet_session=99999999999999.fausse-signature' },
  });
  assert.equal(res.status, 401);
});

test('état initial vide avec réglages par défaut', async () => {
  const { request, login } = await setup();
  await login();
  const { status, body } = await request('GET', '/state');
  assert.equal(status, 200);
  assert.deepEqual(body, {
    sales: [],
    stock: [],
    notes: '',
    fees: { eBay: 0, LBC: 0, Facebook: 0 },
    lastCountry: 'France',
    round: 0,
  });
});

test('création, modification et suppression d’une vente', async () => {
  const { request, login } = await setup();
  await login();
  const s = sale();
  assert.equal((await request('PUT', `/sales/${s.id}`, s)).status, 200);
  assert.equal((await request('PUT', `/sales/${s.id}`, { ...s, vente: 55 })).status, 200);
  let state = (await request('GET', '/state')).body;
  assert.deepEqual(state.sales, [{ ...s, vente: 55 }]);
  assert.equal((await request('DELETE', `/sales/${s.id}`)).status, 200);
  state = (await request('GET', '/state')).body;
  assert.deepEqual(state.sales, []);
});

test('refuse une vente invalide ou un id incohérent', async () => {
  const { request, login } = await setup();
  await login();
  assert.equal((await request('PUT', '/sales/5', sale({ id: 5, vente: 'x' }))).status, 400);
  assert.equal((await request('PUT', '/sales/6', sale({ id: 5 }))).status, 400);
});

test('stock et réglages', async () => {
  const { request, login } = await setup();
  await login();
  const k = stockItem();
  assert.equal((await request('PUT', `/stock/${k.id}`, k)).status, 200);
  assert.equal(
    (await request('PUT', '/meta', { notes: 'brouillon', fees: { eBay: 13 } })).status,
    200,
  );
  const state = (await request('GET', '/state')).body;
  assert.deepEqual(state.stock, [k]);
  assert.equal(state.notes, 'brouillon');
  assert.deepEqual(state.fees, { eBay: 13, LBC: 0, Facebook: 0 });
});

test('import remplace tout le carnet', async () => {
  const { request, login } = await setup();
  await login();
  await request('PUT', '/sales/42', sale({ id: 42 }));
  const backup = {
    format: 'carnet-ventes',
    version: 1,
    data: {
      sales: [sale({ id: 1 }), sale({ id: 2, date: '2025-01-01' })],
      stock: [stockItem()],
      notes: 'n',
      fees: { eBay: 10, LBC: 0, Facebook: 0 },
      lastCountry: 'Belgique',
      round: 0.5,
    },
  };
  const res = await request('POST', '/import', backup);
  assert.deepEqual(res.body, { ok: true, sales: 2, stock: 1 });
  const state = (await request('GET', '/state')).body;
  assert.deepEqual(
    state.sales.map((s) => s.id),
    [2, 1],
  ); // trié par date
  assert.equal(state.lastCountry, 'Belgique');
  assert.equal(state.round, 0.5);
});

test('import invalide refusé sans toucher aux données', async () => {
  const { request, login } = await setup();
  await login();
  await request('PUT', '/sales/42', sale({ id: 42 }));
  assert.equal((await request('POST', '/import', { sales: 'oops' })).status, 400);
  assert.equal((await request('GET', '/state')).body.sales.length, 1);
});

test('requête cross-site de type formulaire bloquée (CSRF)', async () => {
  const { app } = await setup();
  const res = await app.request('/api/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Origin: 'https://evil.example',
    },
    body: 'password=x',
  });
  assert.equal(res.status, 403);
});

test('serveur non configuré : 503 sauf health', async () => {
  const db = await openDb({ url: ':memory:' });
  await migrate(db);
  const app = createApp({ db });
  assert.equal((await app.request('/api/health')).status, 200);
  assert.equal((await app.request('/api/state')).status, 503);
});
