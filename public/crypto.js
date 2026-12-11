// Chiffrement de bout en bout du carnet (ADR-0013). WebCrypto uniquement, sans
// dépendance : ce module tourne dans le navigateur et dans Node (scripts, tests).
//
// mot de passe + sel ─PBKDF2→ maître ─HKDF→ authKey (envoyée au serveur, qui n'en garde
//                                        │         que l'empreinte)
//                                        └HKDF→ KEK (ne quitte jamais l'appareil)
// DEK (AES-GCM 256, une par utilisateur) : chiffre les enregistrements ; le serveur la
// stocke enveloppée par la KEK et par la clé de secours.

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

const PBKDF2_ITERATIONS = 600_000;
export const MIN_PASSWORD = 12;

function toB64(bytes) {
  const view = new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < view.length; i += 0x8000)
    s += String.fromCharCode(...view.subarray(i, i + 0x8000));
  return btoa(s);
}
export const fromB64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
export const randomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
export const newSalt = () => toB64(randomBytes(16));

const AES = { name: 'AES-GCM', length: 256 };

/** Deux sorties indépendantes d'un même secret : authKey (base64) et KEK. */
async function split(ikm, label) {
  const base = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const params = (info) => ({
    name: 'HKDF',
    hash: 'SHA-256',
    salt: new Uint8Array(0),
    info: enc.encode(`carnet-${label}-${info}`),
  });
  const auth = await subtle.deriveBits(params('auth'), base, 256);
  const kek = await subtle.deriveKey(params('kek'), base, AES, false, ['wrapKey', 'unwrapKey']);
  return { authKey: toB64(auth), kek };
}

/** Dérive authKey et KEK d'un mot de passe (lent volontairement : ~0,5 s). */
export async function fromPassword(password, salt, iterations = PBKDF2_ITERATIONS) {
  const base = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const master = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(salt), iterations },
    base,
    256,
  );
  return split(master, 'pwd');
}

/** Sel neuf et authKey d'un mot de passe choisi par l'admin (compte créé ou réinitialisé). */
export async function newCredentials(password) {
  const salt = newSalt();
  const { authKey } = await fromPassword(password, salt);
  return { salt, authKey };
}

// --- Clé de secours : 128 bits affichés en base32 (sans I, L, O, U) ---------------

const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Code aléatoire lisible de n caractères base32 (5 bits chacun), groupés par 4. */
export const randomCode = (n) =>
  [...randomBytes(n)]
    .map((b) => B32[b % 32]) // 256 est multiple de 32 : pas de biais
    .join('')
    .match(/.{1,4}/g)
    .join('-');

export function newRecoveryKey() {
  let bits = '';
  for (const b of randomBytes(16)) bits += b.toString(2).padStart(8, '0');
  bits = bits.padEnd(130, '0'); // 26 caractères de 5 bits
  const chars = bits.match(/.{5}/g).map((g) => B32[parseInt(g, 2)]);
  return chars
    .join('')
    .match(/.{1,4}/g)
    .join('-');
}

function parseRecoveryKey(text) {
  const clean = String(text)
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (clean.length !== 26 || [...clean].some((c) => !B32.includes(c)))
    throw new Error('Clé de secours invalide');
  const bits = [...clean].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Uint8Array.from(bits.slice(0, 128).match(/.{8}/g), (b) => parseInt(b, 2));
}

/** Dérive authKey (recAuth) et KEK d'une clé de secours ; rapide, l'entropie suffit. */
export const fromRecoveryKey = async (text) => split(parseRecoveryKey(text), 'rec');

// --- Clé de données (DEK) ---------------------------------------------------------

export const newDek = () => subtle.generateKey(AES, true, ['encrypt', 'decrypt']);

export async function wrapDek(dek, kek) {
  const iv = randomBytes(12);
  const wrapped = await subtle.wrapKey('raw', dek, kek, { name: 'AES-GCM', iv });
  return toB64(concat(iv, new Uint8Array(wrapped)));
}

/** Déballe la DEK ; non extractible par défaut (pour l'usage courant et IndexedDB). */
export async function unwrapDek(wrapped, kek, extractable = false) {
  const bytes = fromB64(wrapped);
  try {
    return await subtle.unwrapKey(
      'raw',
      bytes.slice(12),
      kek,
      { name: 'AES-GCM', iv: bytes.slice(0, 12) },
      AES,
      extractable,
      ['encrypt', 'decrypt'],
    );
  } catch {
    throw new Error('Clé incorrecte');
  }
}

// --- Enregistrements --------------------------------------------------------------

/** Données associées : un bloc ne peut pas être présenté pour un autre enregistrement. */
export const aad = (kind, id) => (kind === 'meta' ? 'meta' : `${kind}:${id}`);

export async function encryptJson(dek, ad, value) {
  const iv = randomBytes(12);
  const ct = await subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode(ad) },
    dek,
    enc.encode(JSON.stringify(value)),
  );
  return toB64(concat(iv, new Uint8Array(ct)));
}

export async function decryptJson(dek, ad, blob) {
  const bytes = fromB64(blob);
  const plain = await subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: enc.encode(ad) },
    dek,
    bytes.slice(12),
  );
  return JSON.parse(dec.decode(plain));
}

function concat(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}
