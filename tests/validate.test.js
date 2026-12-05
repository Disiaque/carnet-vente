import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasData,
  isValidSale,
  mergeStates,
  normalizeMeta,
  normalizeState,
  readBackup,
} from '../public/validate.js';
import { sale, stockItem } from './helpers.js';

test('accepte une vente complète', () => {
  assert.ok(isValidSale(sale()));
});

test('accepte les ventes créées depuis la feuille libre (champs vides)', () => {
  assert.ok(isValidSale(sale({ virmt: '', fdp: undefined, stk: undefined, quality: undefined })));
});

test('refuse une vente sans montant numérique ou avec une date invalide', () => {
  assert.equal(isValidSale(sale({ vente: '40' })), false);
  assert.equal(isValidSale(sale({ date: '14/03/2025' })), false);
  assert.equal(isValidSale(sale({ id: -1 })), false);
});

test('lit une sauvegarde enveloppée et complète les réglages par défaut', () => {
  const text = JSON.stringify({
    format: 'carnet-ventes',
    version: 1,
    data: { sales: [sale()], stock: [stockItem()] },
  });
  const state = readBackup(text);
  assert.equal(state.sales.length, 1);
  assert.deepEqual(state.fees, { eBay: 0, LBC: 0, Facebook: 0 });
  assert.equal(state.lastCountry, 'France');
});

test('refuse les identifiants en double', () => {
  assert.throws(() => normalizeState({ sales: [sale(), sale()] }), /invalide/);
});

test('normalizeMeta valide un objet partiel', () => {
  assert.deepEqual(normalizeMeta({ notes: 'x' }), { notes: 'x' });
  assert.deepEqual(normalizeMeta({ fees: { eBay: 12.5 } }), {
    fees: { eBay: 12.5, LBC: 0, Facebook: 0 },
  });
  assert.equal(normalizeMeta({ round: 'beaucoup' }), null);
});

test('hasData compte aussi les notes seules', () => {
  assert.equal(hasData(normalizeState({ sales: [] })), false);
  assert.equal(hasData(normalizeState({ sales: [], notes: '2 € BE 15 40' })), true);
});

test('mergeStates : union par identifiant, version serveur prioritaire, notes ajoutées', () => {
  const server = normalizeState({ sales: [sale({ id: 1, vente: 50 })], notes: 'serveur' });
  const local = normalizeState({
    sales: [sale({ id: 1, vente: 10 }), sale({ id: 2 })],
    stock: [stockItem()],
    notes: 'appareil',
  });
  const { state, added } = mergeStates(server, local);
  assert.deepEqual(
    state.sales.map((s) => [s.id, s.vente]),
    [
      [1, 50],
      [2, 40],
    ],
  );
  assert.equal(state.stock.length, 1);
  assert.equal(state.notes, 'serveur\nappareil');
  assert.deepEqual(
    added.sales.map((s) => s.id),
    [2],
  );
  assert.equal(added.notes, true);
});

test('mergeStates : notes déjà présentes sur le serveur non dupliquées', () => {
  const server = normalizeState({ sales: [], notes: 'a\nb' });
  const { state, added } = mergeStates(server, normalizeState({ sales: [], notes: 'b' }));
  assert.equal(state.notes, 'a\nb');
  assert.equal(added.notes, false);
});
