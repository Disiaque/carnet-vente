// Règles des données du carnet (validation, valeurs par défaut, fusion), partagées
// entre le navigateur (sync.js, restauration) et Node (src/, scripts/import.js).
// Module ES sans dépendance : il doit rester chargeable tel quel par les deux.

const SITES = ['eBay', 'LBC', 'Facebook'];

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
const settingValue = (key, value) => (key === 'fees' ? feesOf(value) : value);

/** Valide un objet partiel de réglages ; renvoie null s'il est invalide. */
export function normalizeMeta(meta) {
  if (!meta || typeof meta !== 'object') return null;
  const out = {};
  for (const [key, [isValid]] of Object.entries(SETTINGS)) {
    if (meta[key] === undefined) continue;
    if (!isValid(meta[key])) return null;
    out[key] = settingValue(key, meta[key]);
  }
  return out;
}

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
  const settings = Object.entries(SETTINGS).map(([key, [isValid, fallback]]) => [
    key,
    settingValue(key, isValid(data[key]) ? data[key] : fallback),
  ]);
  return { sales: data.sales, stock, ...Object.fromEntries(settings) };
}

/** Le carnet contient-il quelque chose à ne pas perdre ? (état normalisé) */
export const hasData = (state) =>
  state.sales.length > 0 || state.stock.length > 0 || state.notes.trim() !== '';

/**
 * Fusionne un appareil jamais synchronisé dans l'état du serveur, sans rien perdre
 * (ADR-0010) : ventes et achats absents du serveur ajoutés, version serveur gardée
 * pour un même identifiant, notes de l'appareil ajoutées à la suite si nouvelles.
 * Renvoie l'état fusionné et ce qui a été ajouté (à envoyer au serveur).
 */
export function mergeStates(server, local) {
  const missing = (rows, base) => {
    const ids = new Set(base.map((row) => row.id));
    return rows.filter((row) => !ids.has(row.id));
  };
  const sales = missing(local.sales, server.sales);
  const stock = missing(local.stock, server.stock);
  const extra = local.notes.trim();
  const notesAdded = extra !== '' && !server.notes.includes(extra);
  const notes = !notesAdded
    ? server.notes
    : server.notes.trim()
      ? `${server.notes.trimEnd()}\n${extra}`
      : extra;
  return {
    state: {
      ...server,
      sales: [...server.sales, ...sales],
      stock: [...server.stock, ...stock],
      notes,
    },
    added: { sales, stock, notes: notesAdded },
  };
}

export function readBackup(text) {
  return normalizeState(JSON.parse(text));
}
