// Synchronisation du carnet avec le serveur (/api).
//
// Le localStorage reste la source immédiate (l'app fonctionne hors ligne) ; chaque
// modification est mise dans une file d'attente persistée puis envoyée à l'API.
// Au démarrage et au retour sur l'app, l'état du serveur remplace l'état local
// dès que la file est vide.
//
// Contrat avec index.html :
//  - index.html expose window.carnet = { getState, applyState, toast }
//  - ce module expose window.carnetSync = { pushSale, dropSale, pushStock, dropStock,
//    pushMeta, importAll } et window.carnetValidate (utilisé par exports.js)

import * as validate from './validate.js';

window.carnetValidate = validate;

const QUEUE_KEY = 'carnet-ventes-queue';
const $ = (s) => document.querySelector(s);
const carnet = () => window.carnet;

// mode : 'starting' (on met en file sans envoyer), 'on' (synchro active),
//        'off' (l'utilisateur a choisi de rester en local : rien n'est envoyé)
let mode = 'starting';
let flushing = null;
let metaTimer = null;

let queue = [];
try {
  queue = JSON.parse(localStorage.getItem(QUEUE_KEY)) || [];
} catch {
  queue = [];
}
const persistQueue = () => {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    /* stockage plein : la file reste en mémoire */
  }
};

const setStatus = (text) => {
  const el = $('#sync');
  if (el) el.textContent = text ? ' · ' + text : '';
  $('#logout')?.classList.toggle('hide', mode !== 'on');
};
const statusFromQueue = () => {
  if (mode !== 'on') return;
  setStatus(queue.length ? `${queue.length} modification(s) en attente` : 'Synchronisé');
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function api(method, path, body) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(res.status, data.error || res.statusText);
  return data;
}

/** Ajoute une opération ; une opération plus récente sur le même objet remplace l'ancienne. */
function enqueue(op) {
  if (mode === 'off') return;
  queue = queue.filter((o) => o.key !== op.key);
  queue.push(op);
  persistQueue();
  if (mode === 'on') flush();
}

/** Envoie la file. Renvoie 'ok', 'offline' ou 'auth'. */
function flush() {
  flushing ??= (async () => {
    while (queue.length) {
      const op = queue[0];
      try {
        await api(op.method, op.path, op.body);
      } catch (err) {
        if (!(err instanceof HttpError)) return 'offline';
        if (err.status === 401) return 'auth';
        if (err.status >= 500) return 'offline';
        // 4xx : donnée refusée par le serveur, on l'écarte pour ne pas bloquer la file
        console.warn('Synchro refusée', op, err);
        carnet()?.toast('Une modification a été refusée par le serveur');
      }
      // Retrait par identité : une modification plus récente du même objet,
      // ajoutée pendant l'envoi, reste dans la file.
      queue = queue.filter((o) => o !== op);
      persistQueue();
    }
    return 'ok';
  })().finally(() => {
    // Libéré après l'affectation : avec une file vide, le corps s'exécute de façon
    // synchrone et un `finally` interne remettrait `flushing` à null trop tôt.
    flushing = null;
  });
  return flushing.then((result) => {
    if (result === 'offline') setStatus(`Hors ligne · ${queue.length} en attente`);
    else if (result === 'auth') showLogin();
    else statusFromQueue();
    return result;
  });
}

const metaOf = (S) => ({
  notes: S.notes || '',
  fees: S.fees,
  lastCountry: S.lastCountry || 'France',
  round: Number(S.round) || 0,
});

window.carnetSync = {
  pushSale: (s) => enqueue({ key: 'sale:' + s.id, method: 'PUT', path: '/sales/' + s.id, body: s }),
  dropSale: (id) => enqueue({ key: 'sale:' + id, method: 'DELETE', path: '/sales/' + id }),
  pushStock: (k) =>
    enqueue({ key: 'stock:' + k.id, method: 'PUT', path: '/stock/' + k.id, body: k }),
  dropStock: (id) => enqueue({ key: 'stock:' + id, method: 'DELETE', path: '/stock/' + id }),
  pushMeta() {
    // Les notes changent à chaque frappe : on regroupe les envois.
    clearTimeout(metaTimer);
    metaTimer = setTimeout(() => {
      const S = carnet()?.getState();
      if (S) enqueue({ key: 'meta', method: 'PUT', path: '/meta', body: metaOf(S) });
    }, 800);
  },
  importAll(state) {
    // Un import remplace tout : les opérations en attente deviennent inutiles.
    queue = [];
    enqueue({ key: 'import', method: 'POST', path: '/import', body: state });
  },
};

/** Récupère l'état du serveur et l'applique si aucune modification locale n'est en attente. */
async function pull() {
  if (mode !== 'on' || (await flush()) !== 'ok' || queue.length) return;
  try {
    carnet()?.applyState(validate.normalizeState(await api('GET', '/state')));
    statusFromQueue();
  } catch (err) {
    if (err instanceof HttpError && err.status === 401) showLogin();
    else setStatus('Hors ligne');
  }
}

async function setupSync() {
  let server;
  try {
    server = validate.normalizeState(await api('GET', '/state'));
  } catch (err) {
    if (err instanceof HttpError && err.status === 401) return showLogin();
    if (err instanceof HttpError && err.status === 503) return setStatus('Serveur non configuré');
    return setStatus(queue.length ? `Hors ligne · ${queue.length} en attente` : 'Hors ligne');
  }

  const local = carnet().getState();
  const serverEmpty = !server.sales.length && !server.stock.length;
  const localHasData = local.sales.length > 0 || local.stock.length > 0;

  if (serverEmpty && localHasData) {
    const summary = `${local.sales.length} vente(s) et ${local.stock.length} achat(s)`;
    if (!confirm(`Le serveur est vide. Envoyer les ${summary} de cet appareil vers le serveur ?`)) {
      mode = 'off';
      queue = [];
      persistQueue();
      return setStatus('Non synchronisé (données locales)');
    }
    mode = 'on';
    window.carnetSync.importAll(validate.normalizeState(local));
    const result = await flush();
    if (result === 'ok') carnet().toast('Données envoyées au serveur');
    return;
  }

  mode = 'on';
  await pull();
}

// --- Connexion ---------------------------------------------------------------

function showLogin() {
  mode = 'starting';
  setStatus('Connexion requise');
  $('#lmodal')?.classList.add('open');
  setTimeout(() => $('#lpass')?.focus(), 50);
}

$('#lform')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const err = $('#lerr');
  err.textContent = '';
  try {
    await api('POST', '/login', { password: $('#lpass').value });
    $('#lpass').value = '';
    $('#lmodal').classList.remove('open');
    await setupSync();
  } catch (e) {
    err.textContent = e instanceof HttpError ? e.message : 'Serveur injoignable';
  }
});
$('#loffline')?.addEventListener('click', () => {
  $('#lmodal').classList.remove('open');
  setStatus('Hors connexion · modifications gardées en attente');
});
$('#logout')?.addEventListener('click', async () => {
  try {
    await api('POST', '/logout');
  } catch {
    /* déjà déconnecté ou hors ligne */
  }
  showLogin();
});

// --- Cycle de vie ----------------------------------------------------------------

window.addEventListener('online', () => {
  if (mode === 'on') pull();
  else if (mode === 'starting' && !$('#lmodal')?.classList.contains('open')) setupSync();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && mode === 'on') pull();
});

if (location.protocol === 'file:') setStatus('Sauvegardé dans ce navigateur');
else setupSync();
