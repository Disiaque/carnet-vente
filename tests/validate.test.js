import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidSale, normalizeMeta, normalizeState, readBackup } from '../public/validate.js';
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
