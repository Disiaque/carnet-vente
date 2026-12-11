// Liaison du carnet avec le serveur (/api). Le carnet vit uniquement sur le serveur
// (ADR-0015) : rien n'est gardé dans le navigateur, sauf la clé de chiffrement
// (compte.js). Tant que le carnet n'est pas chargé, ou sans connexion au serveur,
// l'app est bloquée par l'écran #omodal.
//
// Chiffrement de bout en bout (ADR-0013) : chaque modification est validée
// (validate.js) puis chiffrée avec la clé de données (DEK) à l'envoi ; l'état du
// serveur est déchiffré et validé à la réception.
//
// Contrat avec index.html :
//  - index.html expose window.carnet = { getState, applyState, toast }
//  - ce module expose window.carnetSync = { pushSale, dropSale, pushStock, dropStock,
//    pushMeta, importAll } et window.carnetValidate (utilisé par index.html avant d'enregistrer
//    une vente ou un achat, et par restoreBackup)

import * as validate from './validate.js';
import { aad, decryptJson, encryptJson } from './crypto.js';
import { api, HttpError, logout } from './api.js';
import {
  forget,
  getDek,
  onSignedIn,
  remember,
  showAccount,
  showLogin as openLogin,
} from './compte.js';

window.carnetValidate = validate;

// Anciennes données du carnet dans le navigateur (avant ADR-0015) : effacées sans
// condition, le serveur fait foi.
for (const key of Object.keys(localStorage))
  if (key.startsWith('carnet-ventes')) localStorage.removeItem(key);

const $ = (s) => document.querySelector(s);
const carnet = () => window.carnet;

// ready : carnet chargé et serveur joignable ; sinon l'app est bloquée et rien n'est envoyé.
let ready = false;
let flushing = null;
let metaTimer = null;
let edits = 0; // compteur de modifications locales, pour détecter celles faites pendant un pull
// Modifications pas encore acceptées par le serveur ; en mémoire seulement.
let queue = [];
// Compte dont le carnet est chargé : une reconnexion au même compte garde la file.
let userId = null;
// Génération : incrémentée à chaque (re)démarrage ou déconnexion ; un chargement
// lancé par une génération précédente est abandonné à son retour.
let gen = 0;
// Déconnexion faite hors ligne : la session serveur sera fermée au retour du réseau.
let logoutPending = false;

const setStatus = (text) => {
  $('#sync').textContent = text ? ' · ' + text : '';
};
const statusFromQueue = () => setStatus(queue.length ? 'Envoi…' : 'Enregistré');

/**
 * Écran bloquant : chargement, carnet illisible ou serveur injoignable (« Réessayer »
 * seulement dans ce dernier cas) ; « Se déconnecter » est toujours proposé.
 */
function block(title, message, { retry = true } = {}) {
  ready = false;
  if (metaTimer) queueMeta(); // un réglage en cours de frappe reste dans la file
  $('#otitle').textContent = title;
  $('#omsg').textContent = message;
  $('#oretry').classList.toggle('hide', !retry);
  $('#omodal').classList.add('open');
}
const showOffline = (message) => {
  setStatus('Pas de connexion');
  block('Pas de connexion', message);
};
const offlineMessage = () =>
  queue.length
    ? `Le serveur est injoignable. ${queue.length} modification(s) pas encore enregistrée(s) partiront au retour du réseau : ne ferme pas l’app d’ici là.`
    : 'Le serveur est injoignable. Ton carnet s’affichera dès le retour du réseau.';

const settingsOf = (state) => Object.fromEntries(validate.SETTINGS_KEYS.map((k) => [k, state[k]]));

/** Requête réellement envoyée : corps chiffré, ou null si la clé manque (reconnexion). */
async function sealed(op) {
  if (op.method === 'DELETE') return op;
  const dek = await getDek();
  if (!dek) return null;
  const [kind, id] = op.key.split(':');
  const seal = (k, value, i) => encryptJson(dek, aad(k, i), value);
  if (kind === 'import') {
    const rows = (k, list) =>
      Promise.all(list.map(async (r) => ({ id: r.id, blob: await seal(k, r, r.id) })));
    const body = {
      sales: await rows('sale', op.body.sales),
      stock: await rows('stock', op.body.stock),
      meta: await seal('meta', settingsOf(op.body)),
    };
    return { ...op, body };
  }
  return { ...op, body: { blob: await seal(kind, op.body, id) } };
}

class UnreadableError extends Error {}

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id);

/**
 * État du serveur déchiffré et validé. Un bloc indéchiffrable (autre clé, altération)
 * rend le carnet illisible ; une ligne déchiffrée mais invalide est seulement écartée.
 */
async function fetchState() {
  const raw = await api('GET', '/state');
  const dek = await getDek();
  if (!dek) throw new HttpError(401, 'Connexion requise');
  let sales, stock, meta;
  try {
    const open = (kind) => (r) => decryptJson(dek, aad(kind, r.id), r.blob);
    sales = await Promise.all(raw.sales.map(open('sale')));
    stock = await Promise.all(raw.stock.map(open('stock')));
    meta = raw.meta ? await decryptJson(dek, 'meta', raw.meta) : {};
  } catch {
    throw new UnreadableError();
  }
  const validSales = sales.filter(validate.isValidSale);
  const validStock = stock.filter(validate.isValidStock);
  const skipped = sales.length - validSales.length + stock.length - validStock.length;
  if (skipped) carnet().toast(`${skipped} ligne(s) invalide(s) ignorée(s)`);
  return validate.normalizeState({
    ...meta,
    sales: validSales.sort(byDate),
    stock: validStock.sort(byDate),
  });
}

const needsLogin = (err) =>
  err instanceof HttpError && (err.status === 401 || err.code === 'setup' || err.code === 'admin');

/** Erreur de lecture ou d'envoi : reconnexion, page admin, ou écran hors ligne. */
function serverError(err) {
  if (err instanceof UnreadableError)
    return block(
      'Carnet illisible',
      'Les données du serveur sont illisibles avec la clé de cet appareil. Déconnecte-toi puis reconnecte-toi.',
      { retry: false },
    );
  if (err instanceof HttpError && err.code === 'admin') return location.assign('/admin.html');
  if (needsLogin(err)) return showLogin();
  if (err instanceof HttpError && err.status === 503)
    return showOffline('Le serveur n’est pas configuré.');
  showOffline(offlineMessage());
}

/** Met une opération en file ; une opération plus récente sur le même objet remplace l'ancienne. */
function add(op) {
  edits++;
  queue = queue.filter((o) => o.key !== op.key);
  queue.push(op);
}
function enqueue(op) {
  if (!ready) return; // l'app est bloquée : rien ne peut être modifié
  add(op);
  flush();
}

// Une modification n'est pas encore partie : ne pas appliquer l'état serveur.
const busy = () => queue.length > 0 || metaTimer !== null;

/** Envoie la file. Renvoie 'ok', 'offline', 'auth', 'rejected' ou 'stale' (résultat périmé). */
function flush() {
  const g = gen;
  flushing ??= (async () => {
    while (queue.length) {
      const op = queue[0];
      try {
        const req = await sealed(op);
        if (!req) return new HttpError(401, 'Connexion requise');
        await api(req.method, req.path, req.body);
      } catch (err) {
        if (needsLogin(err)) return err;
        if (!(err instanceof HttpError) || err.status >= 500) return 'offline';
        // 4xx : donnée refusée. On l'abandonne et on recharge le carnet du serveur.
        console.warn('Modification refusée', op.method, op.key, err.status);
        queue = queue.filter((o) => o !== op);
        return { rejected: err.message };
      }
      // Retrait par identité : une modification plus récente du même objet,
      // ajoutée pendant l'envoi, reste dans la file.
      queue = queue.filter((o) => o !== op);
    }
    return 'ok';
  })().finally(() => {
    // Libéré après l'affectation : avec une file vide, le corps s'exécute de façon
    // synchrone et un `finally` interne remettrait `flushing` à null trop tôt.
    flushing = null;
  });
  return flushing.then((result) => {
    if (g !== gen) return 'stale'; // déconnexion ou redémarrage entre-temps
    if (result instanceof HttpError) {
      serverError(result);
      return 'auth';
    }
    if (result === 'offline') showOffline(offlineMessage());
    else if (result.rejected) {
      carnet().toast('Refusé par le serveur : ' + result.rejected);
      pull();
      return 'rejected';
    } else if (ready) statusFromQueue();
    return result;
  });
}

/**
 * Filet de sécurité : index.html valide avant de modifier le carnet ; une ligne
 * invalide qui arriverait ici n'est pas envoyée (elle rendrait le carnet illisible).
 */
const checked = (isValid, push) => (row) => {
  if (isValid(row)) return push(row);
  carnet().toast('Donnée invalide : non enregistrée.');
};

window.carnetSync = {
  pushSale: checked(validate.isValidSale, (s) =>
    enqueue({ key: 'sale:' + s.id, method: 'PUT', path: '/sales/' + s.id, body: s }),
  ),
  dropSale: (id) => enqueue({ key: 'sale:' + id, method: 'DELETE', path: '/sales/' + id }),
  pushStock: checked(validate.isValidStock, (k) =>
    enqueue({ key: 'stock:' + k.id, method: 'PUT', path: '/stock/' + k.id, body: k }),
  ),
  dropStock: (id) => enqueue({ key: 'stock:' + id, method: 'DELETE', path: '/stock/' + id }),
  pushMeta() {
    // Les commissions changent à chaque frappe : on regroupe les envois.
    if (!ready) return;
    edits++;
    clearTimeout(metaTimer);
    metaTimer = setTimeout(queueMeta, 800);
  },
  importAll(state) {
    // Un import remplace tout (état validé par readBackup) : la file devient inutile.
    queue = [];
    enqueue({ key: 'import', method: 'POST', path: '/import', body: state });
  },
};

/** Met les réglages en file ; ne les envoie que si l'app n'est pas bloquée. */
function queueMeta() {
  clearTimeout(metaTimer);
  metaTimer = null;
  // Seuls les réglages sont validés : une vente invalide ne doit pas bloquer les réglages.
  const settings = settingsOf(
    validate.normalizeState({ ...settingsOf(carnet().getState()), sales: [] }),
  );
  add({ key: 'meta', method: 'PUT', path: '/meta', body: settings });
  if (ready) flush();
}

/** Charge le carnet du serveur, sauf si une modification n'est pas encore partie. */
async function pull() {
  const g = gen;
  if ((await flush()) !== 'ok' || busy()) return;
  const editsBefore = edits;
  let server, me;
  try {
    server = await fetchState();
    if (!ready) me = await api('GET', '/auth/me'); // premier chargement : panneau « Mon compte »
  } catch (err) {
    if (g === gen) serverError(err);
    return;
  }
  // Déconnexion ou changement de compte pendant la requête : résultat périmé.
  if (g !== gen) return;
  // Une modification a pu être faite (voire déjà envoyée) pendant la requête :
  // l'état reçu est peut-être plus ancien qu'elle.
  if (busy() || edits !== editsBefore) return;
  if (me) {
    userId ??= me.id;
    showAccount(me);
  }
  carnet().applyState(server);
  ready = true;
  $('#omodal').classList.remove('open');
  $('#compte').classList.remove('hide');
  statusFromQueue();
}

/** Démarre (ou relance) : bloque, envoie ce qui reste en mémoire, puis charge le carnet. */
function start() {
  gen++;
  setStatus('Chargement…');
  block('Chargement…', 'Ton carnet arrive.', { retry: false });
  return pull().catch((err) => {
    console.error(err);
    showOffline('Erreur inattendue. Réessaie.');
  });
}

// --- Connexion ---------------------------------------------------------------

/**
 * Session refusée par le serveur (expirée, suspendue, mot de passe changé ailleurs) :
 * le carnet disparaît de l'écran et la clé de l'appareil est oubliée. La file en
 * mémoire est gardée pour une reconnexion au même compte.
 */
function showLogin() {
  gen++;
  ready = false;
  if (metaTimer) queueMeta();
  setStatus('Connexion requise');
  $('#omodal').classList.remove('open');
  $('#oretry').classList.add('hide'); // pas de relance automatique sous la connexion
  carnet().applyState(validate.normalizeState({ sales: [] }));
  $('#compte').classList.add('hide');
  // Une fiche ouverte ne doit pas survivre à la session (ni être enregistrée dans un autre compte).
  document.querySelectorAll('#modal, #smodal').forEach((m) => m.classList.remove('open'));
  forget();
  openLogin();
}

/** Ferme la session serveur ; hors ligne, réessaie au retour du réseau. */
async function closeSession() {
  logoutPending = !(await logout());
  return !logoutPending;
}

onSignedIn(async (me, dek) => {
  if (userId !== null && userId !== me.id) {
    // Autre compte : les modifications en attente du précédent ne peuvent plus partir.
    if (
      queue.length &&
      !confirm(
        `${queue.length} modification(s) de l’autre compte n’ont pas été enregistrées et seront perdues. Continuer ?`,
      )
    ) {
      await logout();
      return openLogin();
    }
    queue = [];
  }
  userId = me.id;
  await remember(dek);
  await start();
});

async function confirmSignOut() {
  if (metaTimer) queueMeta();
  if (queue.length && ready) await flush();
  if (
    queue.length &&
    !confirm(
      `${queue.length} modification(s) pas encore enregistrée(s) seront perdues. Se déconnecter quand même ?`,
    )
  )
    return;
  clearTimeout(metaTimer);
  metaTimer = null;
  queue = [];
  userId = null;
  if (!(await closeSession()))
    alert(
      'Pas de réseau : cet appareil est déconnecté, mais la session sur le serveur ne sera fermée qu’au retour du réseau. Ne ferme pas l’app d’ici là.',
    );
  showLogin();
}
$('#logout').addEventListener('click', confirmSignOut);
$('#ologout').addEventListener('click', confirmSignOut);

// --- Cycle de vie ----------------------------------------------------------------

$('#oretry').addEventListener('click', start);
window.addEventListener('online', () => {
  if (logoutPending) closeSession();
  // Seulement depuis l'écran « Pas de connexion » (pas pendant un chargement en cours).
  if (!ready && !$('#oretry').classList.contains('hide')) start();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ready) pull();
});

start();
