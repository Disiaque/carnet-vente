import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aad,
  decryptJson,
  encryptJson,
  fromPassword,
  fromRecoveryKey,
  fromB64,
  newDek,
  newRecoveryKey,
  newSalt,
  unwrapDek,
  wrapDek,
} from '../public/crypto.js';

const FAST = 1000; // itérations réduites pour les tests

test('même mot de passe et sel : même authKey ; autre sel : autre authKey', async () => {
  const s = newSalt();
  const a = await fromPassword('mot de passe long', s, FAST);
  const b = await fromPassword('mot de passe long', s, FAST);
  const c = await fromPassword('mot de passe long', newSalt(), FAST);
  assert.equal(a.authKey, b.authKey);
  assert.notEqual(a.authKey, c.authKey);
  assert.equal(fromB64(a.authKey).length, 32);
});

test('DEK enveloppée par le mot de passe : déballage avec la bonne clé seulement', async () => {
  const s = newSalt();
  const { kek } = await fromPassword('bon mot de passe', s, FAST);
  const dek = await newDek();
  const wrapped = await wrapDek(dek, kek);
  assert.equal(fromB64(wrapped).length, 60);
  const again = await unwrapDek(wrapped, (await fromPassword('bon mot de passe', s, FAST)).kek);
  const blob = await encryptJson(dek, 'sale:1', { vente: 40 });
  assert.deepEqual(await decryptJson(again, 'sale:1', blob), { vente: 40 });
  const wrong = await fromPassword('mauvais', s, FAST);
  await assert.rejects(unwrapDek(wrapped, wrong.kek), /Clé incorrecte/);
});

test('DEK déballée non extractible par défaut', async () => {
  const { kek } = await fromPassword('x', newSalt(), FAST);
  const wrapped = await wrapDek(await newDek(), kek);
  assert.equal((await unwrapDek(wrapped, kek)).extractable, false);
  assert.equal((await unwrapDek(wrapped, kek, true)).extractable, true);
});

test('clé de secours : format, tolérance de saisie, rejet', async () => {
  const k = newRecoveryKey();
  assert.match(k, /^([0-9A-Z]{4}-){6}[0-9A-Z]{2}$/);
  const a = await fromRecoveryKey(k);
  const b = await fromRecoveryKey(' ' + k.toLowerCase().replace(/-/g, ' ') + ' ');
  assert.equal(a.authKey, b.authKey);
  const dek = await newDek();
  const wrapped = await wrapDek(dek, a.kek);
  await unwrapDek(wrapped, b.kek);
  await assert.rejects(fromRecoveryKey('ABCD'), /invalide/);
});

test('blob altéré, mauvaise AAD ou mauvaise clé : rejet', async () => {
  const dek = await newDek();
  const blob = await encryptJson(dek, aad('sale', 1), { piece: '2 €' });
  await assert.rejects(decryptJson(dek, aad('sale', 2), blob));
  await assert.rejects(decryptJson(dek, aad('stock', 1), blob));
  await assert.rejects(decryptJson(await newDek(), aad('sale', 1), blob));
  const bytes = fromB64(blob);
  bytes[bytes.length - 1] ^= 1;
  await assert.rejects(decryptJson(dek, aad('sale', 1), Buffer.from(bytes).toString('base64')));
  assert.equal(aad('meta', 0), 'meta');
});

test('gros contenu (notes) chiffré sans dépassement de pile', async () => {
  const dek = await newDek();
  const notes = 'x'.repeat(200_000);
  assert.equal(
    (await decryptJson(dek, 'meta', await encryptJson(dek, 'meta', { notes }))).notes,
    notes,
  );
});
