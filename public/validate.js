// Règles des données du carnet (validation, valeurs par défaut), appliquées dans le
// navigateur : avant chiffrement de chaque vente, achat et réglage (sync.js), à la
// restauration d'une sauvegarde et à la réception de l'état du serveur (ADR-0013).
// Testées sous Node. Module ES sans dépendance : il doit rester chargeable tel quel par les deux.

const SITES = ['eBay', 'LBC', 'Facebook'];

const isText = (value) => typeof value === 'string';
// Champ d'une vente ou d'un achat : borné, pour qu'une ligne chiffrée tienne dans la
// limite du serveur (64 Ko).
const MAX_FIELD = 1000;
const isShort = (value) => isText(value) && value.length <= MAX_FIELD;
// Date qui existe au calendrier (pas de 2026-13-01) : le Bilan découpe les ventes par période.
const isDate = (value) => {
  if (!isText(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + 'T12:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
};
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isId = (value) => Number.isSafeInteger(value) && value > 0;
const isUnique = (rows) => new Set(rows.map((row) => row.id)).size === rows.length;

export function isValidSale(s) {
  return (
    !!s &&
    typeof s === 'object' &&
    isId(s.id) &&
    isDate(s.date) &&
    ['piece', 'site'].every((k) => isShort(s[k])) &&
    ['nom', 'pays', 'suivi', 'statut', 'lot', 'quality'].every(
      (k) => s[k] === undefined || isShort(s[k]),
    ) &&
    ['achat', 'port', 'vente'].every((k) => isNumber(s[k])) &&
    ['virmt', 'fdp', 'stk'].every((k) => s[k] === undefined || s[k] === '' || isNumber(s[k])) &&
    (s.qte === undefined || isId(s.qte))
  );
}

export function isValidStock(k) {
  return (
    !!k &&
    typeof k === 'object' &&
    isId(k.id) &&
    isDate(k.date) &&
    isShort(k.piece) &&
    ['quality', 'site'].every((key) => k[key] === undefined || isShort(k[key])) &&
    isId(k.qte) &&
    isNumber(k.prix)
  );
}

const feesOf = (fees) =>
  Object.fromEntries(SITES.map((key) => [key, isNumber(fees?.[key]) ? fees[key] : 0]));

// Réglages : clé → [test, valeur par défaut]. Source unique des valeurs par défaut.
const SETTINGS = {
  notes: [isText, ''],
  fees: [(value) => !!value && typeof value === 'object', {}],
  lastCountry: [isText, 'France'],
  round: [isNumber, 0],
};
export const SETTINGS_KEYS = Object.keys(SETTINGS);

/**
 * Valide un état complet (sauvegarde enveloppée {format,version,data} ou objet brut)
 * et renvoie un état normalisé, réglages manquants complétés. Lève une erreur si invalide.
 */
export function normalizeState(parsed) {
  const data = parsed?.format === 'carnet-ventes' && parsed.version === 1 ? parsed.data : parsed;
  const fail = () => {
    throw new Error('Fichier de sauvegarde invalide.');
  };
  if (
    !data ||
    !Array.isArray(data.sales) ||
    (data.stock !== undefined && !Array.isArray(data.stock))
  )
    fail();
  const stock = data.stock ?? [];
  if (!data.sales.every(isValidSale) || !isUnique(data.sales)) fail();
  if (!stock.every(isValidStock) || !isUnique(stock)) fail();
  const settings = Object.entries(SETTINGS).map(([key, [isValid, fallback]]) => {
    const value = isValid(data[key]) ? data[key] : fallback;
    return [key, key === 'fees' ? feesOf(value) : value];
  });
  return { sales: data.sales, stock, ...Object.fromEntries(settings) };
}

export function readBackup(text) {
  return normalizeState(JSON.parse(text));
}
