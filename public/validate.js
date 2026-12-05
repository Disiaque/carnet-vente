// Règles de validation des données du carnet, partagées entre le navigateur
// (sync.js, restauration de sauvegarde) et l'API (src/app.js).
// Module ES sans dépendance : il doit rester chargeable tel quel par les deux.

export const SITES = ['eBay', 'LBC', 'Facebook'];

const isText = (value) => typeof value === 'string';
const isDate = (value) => isText(value) && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isId = (value) => Number.isSafeInteger(value) && value > 0;
const isUnique = (rows) => new Set(rows.map((row) => row.id)).size === rows.length;

export function isValidSale(s) {
  return (
    !!s &&
    typeof s === 'object' &&
    isId(s.id) &&
    isDate(s.date) &&
    ['piece', 'site'].every((k) => isText(s[k])) &&
    ['nom', 'pays', 'suivi', 'statut', 'lot', 'quality'].every(
      (k) => s[k] === undefined || isText(s[k]),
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
    isText(k.piece) &&
    isId(k.qte) &&
    isNumber(k.prix)
  );
}

/** Valide un objet partiel de réglages ; renvoie null s'il est invalide. */
export function normalizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return null;
  const out = {};
  if (meta.notes !== undefined) {
    if (!isText(meta.notes)) return null;
    out.notes = meta.notes;
  }
  if (meta.lastCountry !== undefined) {
    if (!isText(meta.lastCountry)) return null;
    out.lastCountry = meta.lastCountry;
  }
  if (meta.round !== undefined) {
    if (!isNumber(meta.round)) return null;
    out.round = meta.round;
  }
  if (meta.fees !== undefined) {
    if (!meta.fees || typeof meta.fees !== 'object') return null;
    out.fees = Object.fromEntries(
      SITES.map((key) => [key, isNumber(meta.fees[key]) ? meta.fees[key] : 0]),
    );
  }
  return out;
}

/**
 * Valide un état complet (sauvegarde enveloppée {format,version,data} ou objet brut)
 * et renvoie un état normalisé. Lève une erreur si les données sont invalides.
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
  return {
    sales: data.sales,
    stock,
    fees: Object.fromEntries(
      SITES.map((key) => [key, isNumber(data.fees?.[key]) ? data.fees[key] : 0]),
    ),
    notes: isText(data.notes) ? data.notes : '',
    lastCountry: isText(data.lastCountry) ? data.lastCountry : 'France',
    round: isNumber(data.round) ? data.round : 0,
  };
}

export function readBackup(text) {
  return normalizeState(JSON.parse(text));
}
