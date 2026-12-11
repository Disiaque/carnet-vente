import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidSale, isValidStock, normalizeState, readBackup } from '../public/validate.js';
import { sale, stockItem } from './helpers.js';

test('accepte une vente complète', () => {
  assert.ok(isValidSale(sale()));
});

test('accepte une vente aux champs facultatifs vides', () => {
  assert.ok(isValidSale(sale({ virmt: '', fdp: undefined, stk: undefined, quality: undefined })));
});

test('refuse une vente sans montant numérique ou avec une date invalide', () => {
  assert.equal(isValidSale(sale({ vente: '40' })), false);
  assert.equal(isValidSale(sale({ date: '14/03/2025' })), false);
  for (const date of ['2026-13-01', '2026-02-30', '2026-00-10', '2026-01-32'])
    assert.equal(isValidSale(sale({ date })), false, date);
  assert.ok(isValidSale(sale({ date: '2028-02-29' })));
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

test('refuse un texte de plus de 1000 caractères dans une vente ou un achat', () => {
  assert.equal(isValidSale({ ...sale(), nom: 'x'.repeat(1001) }), false);
  assert.equal(isValidSale({ ...sale(), nom: 'x'.repeat(1000) }), true);
  assert.equal(isValidStock({ ...stockItem(), piece: 'x'.repeat(1001) }), false);
});

test('accepte la qualité et le site prévu d’un achat, facultatifs', () => {
  assert.ok(isValidStock(stockItem()));
  assert.ok(isValidStock(stockItem({ quality: 'BU', site: 'LBC' })));
  assert.ok(isValidStock(stockItem({ quality: '', site: '' })));
  assert.equal(isValidStock(stockItem({ quality: 3 })), false);
  assert.equal(isValidStock(stockItem({ site: 'x'.repeat(1001) })), false);
});
