// Génère une sauvegarde fictive sur 2026 (stock et ventes) pour tester l'app en local :
// `npm run demo`, puis « Restaurer un fichier » dans un compte vendeur de test.
// Jeu reproductible (graine fixe), vérifié par les mêmes règles que l'app (validate.js).
import { mkdirSync, writeFileSync } from 'node:fs';
import { readBackup } from '../public/validate.js';

const OUT = 'data/demo-2026.json';
const END = '2026-12-10';

// Générateur pseudo-aléatoire (mulberry32) : même graine, même carnet.
let seed = 2026;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (list) => list[Math.floor(rnd() * list.length)];
const between = (min, max) => min + rnd() * (max - min);
const int = (min, max) => Math.floor(between(min, max + 1));
const cents = (v) => Math.round(v * 100) / 100;
const day = (d) => d.toISOString().slice(0, 10);
const addDays = (date, n) => {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return day(d);
};
const dayOfYear = (n) => addDays('2026-01-01', n);

// Pièces : désignation, qualité, prix d'achat unitaire, prix de vente habituel.
const PIECES = [
  ['2 € Monaco 2025', 'BE', 18, 45],
  ['2 € Vatican 2024', 'BU', 9, 24],
  ['2 € Saint-Marin 2023', 'BU', 6, 15],
  ['2 € Andorre 2022', 'BU', 7, 17],
  ['2 € France JO Paris 2024', 'UNC', 2.5, 6],
  ['2 € Allemagne 2026 Hambourg', 'UNC', 2.2, 5],
  ['2 € Luxembourg 2025', 'BE', 22, 48],
  ['Coffret BU France 2025', 'BU', 28, 55],
  ['Coffret BE Monaco 2024', 'BE', 90, 160],
  ['10 € argent Régions 2011', 'FDC', 11, 22],
  ['5 francs Semeuse 1960', 'AUTRE', 6, 14],
  ['20 cts Mariannes 2001', 'BS', 0.6, 3],
  ['2 € Malte 2025 Proof', 'PROOF', 35, 70],
  ['1 € Grèce 2002 fautée', 'AUTRE', 4, 30],
];
const SITES = ['eBay', 'eBay', 'eBay', 'LBC', 'Facebook'];
const PAYS = ['France', 'France', 'France', 'France', 'Belgique', 'Allemagne', 'Italie', 'Espagne'];
const NOMS = ['Martin', 'Bernard', 'Dubois', 'Laurent', 'Moreau', 'Lefèvre', 'Garnier', 'Rousseau'];
const PORTS = [1.29, 1.8, 2.16, 3.24, 4.6];
const FEES = { eBay: 11, LBC: 0, Facebook: 0 }; // eBay : utilisé tant que le virement manque

let nextId = Date.UTC(2026, 0, 1);
const id = () => (nextId += int(1000, 60000));

// Achats de stock : environ 40 sur l'année, à l'unité, en lot ou en lot mélangé.
const stock = [];
const baseOf = new Map(); // achat → pièce de référence (lots non mélangés)
for (let i = 0; i < 40; i++) {
  const [piece, quality, unit] = pick(PIECES);
  const mixed = rnd() < 0.15;
  const qte = mixed ? int(10, 30) : pick([1, 1, 2, 3, 5, 10]);
  const k = {
    id: id(),
    date: dayOfYear(int(0, 320)),
    piece: mixed ? `Lot mélangé ${qte} pièces 2 €` : qte > 1 ? `Lot ${qte} × ${piece}` : piece,
    qte,
    prix: cents(qte * (mixed ? 3.2 : unit) * between(0.8, 1.1)),
    mixed,
    quality: mixed ? '' : quality,
    site: pick(SITES),
  };
  stock.push(k);
  if (!mixed)
    baseOf.set(
      k.id,
      PIECES.find((p) => p[0] === piece),
    );
}
stock.sort((a, b) => a.date.localeCompare(b.date));
const left = new Map(stock.map((k) => [k.id, k.qte]));

// Ventes : environ 150, dont une partie tirée du stock, de plus en plus fréquentes dans l'année.
const sales = [];
while (sales.length < 150) {
  const date = dayOfYear(Math.floor(Math.sqrt(rnd()) * 343));
  const site = pick(SITES);
  const sold =
    rnd() < 0.6 && stock.find((k) => k.date <= date && left.get(k.id) > 0 && rnd() < 0.3);
  let piece, quality, achat, ref, base;
  let qte;
  if (sold) {
    base = baseOf.get(sold.id) ?? pick(PIECES);
    qte = Math.min(left.get(sold.id), rnd() < 0.15 ? int(2, 3) : 1);
    left.set(sold.id, left.get(sold.id) - qte);
    piece = base[0];
    quality = sold.quality || base[1];
    achat = cents((sold.prix / sold.qte) * qte);
    ref = sold.id;
  } else {
    base = pick(PIECES);
    qte = rnd() < 0.1 ? int(2, 5) : 1;
    piece = base[0];
    quality = base[1];
    achat = rnd() < 0.08 ? 0 : cents(base[2] * qte * between(0.8, 1.2)); // quelques achats manquants
    ref = '';
  }
  const port = pick(PORTS);
  const shipping = cents(Math.ceil(port * 2) / 2); // port facturé, inclus dans le prix
  const vente = cents(base[3] * qte * between(0.7, 1.25) + shipping);
  const age = (Date.parse(END) - Date.parse(date)) / 864e5;
  const statut = age > 10 ? 'Livré' : age > 3 ? 'Expédié' : pick(['À expédier', 'Expédié']);
  const virmt = site === 'eBay' && age > 5 && rnd() < 0.9 ? cents(vente * between(0.86, 0.93)) : '';
  sales.push({
    id: id(),
    date,
    site,
    piece,
    quality,
    nom: rnd() < 0.8 ? pick(NOMS) : '',
    pays: pick(PAYS),
    suivi: statut === 'À expédier' ? '' : 'LA' + int(100000000, 999999999) + 'FR',
    achat,
    port,
    vente,
    statut,
    virmt,
    stk: ref,
    lot: qte > 1 ? '1' : '0',
    qte,
  });
}

const data = {
  sales,
  stock,
  notes: '',
  fees: FEES,
  lastCountry: 'France',
};
const text = JSON.stringify({ format: 'carnet-ventes', version: 1, data }, null, 2);
readBackup(text); // lève une erreur si une ligne ne respecte pas les règles de l'app
mkdirSync('data', { recursive: true });
writeFileSync(OUT, text);
console.log(
  `${OUT} : ${sales.length} ventes, ${stock.length} achats (2026). À restaurer dans un compte de test.`,
);
