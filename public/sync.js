// Synchronisation du carnet avec le serveur (/api).
//
// Le localStorage reste la source immédiate (l'app fonctionne hors ligne) ; chaque
// modification est mise dans une file d'attente persistée puis envoyée à l'API.
// Au démarrage et au retour sur l'app, l'état du serveur remplace l'état local
// dès que rien n'est en attente (ADR-0006). Un carnet local non vide n'est jamais
// remplacé sans accord : envoi vers un serveur vide, ou fusion au premier
// rattachement d'un appareil (ADR-0010).
//
// Contrat avec index.html :
//  - index.html expose window.carnet = { getState, applyState, toast }
//  - ce module expose window.carnetSync = { pushSale, dropSale, pushStock, dropStock,
//    pushMeta, importAll } et window.carnetValidate (utilisé par exports.js)

import * as validate from './validate.js';

window.carnetValidate = validate;

const QUEUE_KEY = 'carnet-ventes-queue';
// Posé quand l'appareil a été aligné une première fois sur le serveur.
const SYNCED_KEY = 'carnet-ventes-synced';
const $ = (s) => document.querySelector(s);
const carnet = () => window.carnet;

// mode : 'starting'  (on met en file sans envoyer),
//        'on'        (synchro active),
//        'off'       (l'utilisateur a choisi de rester en local : rien n'est envoyé),
//        'suspended' (donnée refusée ou carnet local invalide : on garde la file, on
//                     n'envoie rien et on n'écrase rien)
let mode = 'starting';
let flushing = null;
let metaTimer = null;
let edits = 0; // compteur de modifications locales, pour détecter celles faites pendant un pull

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
const suspend = (reason) => {
  mode = 'suspended';
  setStatus('Synchro suspendue');
  carnet()?.toast(reason + ' Télécharge une sauvegarde (onglet Bilan).');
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
  edits++;
  queue = queue.filter((o) => o.key !== op.key);
  queue.push(op);
  persistQueue();
  if (mode === 'on') flush();
}

// Une modification locale n'est pas encore partie : ne pas appliquer l'état serveur.
const busy = () => queue.length > 0 || metaTimer !== null;

/** Envoie la file. Renvoie 'ok', 'offline', 'auth' ou 'rejected'. */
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
        // 4xx : donnée refusée. On la garde en file et on suspend : la retirer
        // laisserait le prochain pull() effacer la modification de l'écran.
        console.warn('Synchro refusée', op, err);
        return 'rejected';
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
    else if (result === 'rejected') suspend('Une modification a été refusée par le serveur.');
    else statusFromQueue();
    return result;
  });
}

/** État local validé, ou null s'il est invalide (synchro suspendue, sauf en mode silencieux). */
function localState({ quiet = false } = {}) {
  try {
    return validate.normalizeState(carnet().getState());
  } catch {
    if (!quiet) suspend('Données de cet appareil illisibles pour la synchro.');
    return null;
  }
}

function applyServerState(state) {
  carnet().applyState(state);
  localStorage.setItem(SYNCED_KEY, '1');
  statusFromQueue();
}

window.carnetSync = {
  pushSale: (s) => enqueue({ key: 'sale:' + s.id, method: 'PUT', path: '/sales/' + s.id, body: s }),
  dropSale: (id) => enqueue({ key: 'sale:' + id, method: 'DELETE', path: '/sales/' + id }),
  pushStock: (k) =>
    enqueue({ key: 'stock:' + k.id, method: 'PUT', path: '/stock/' + k.id, body: k }),
  dropStock: (id) => enqueue({ key: 'stock:' + id, method: 'DELETE', path: '/stock/' + id }),
  pushMeta() {
    // Les notes changent à chaque frappe : on regroupe les envois.
    if (mode === 'off') return;
    edits++;
    clearTimeout(metaTimer);
    metaTimer = setTimeout(() => {
      metaTimer = null;
      const state = localState({ quiet: true });
      if (!state) return;
      const settings = Object.fromEntries(validate.SETTINGS_KEYS.map((k) => [k, state[k]]));
      enqueue({ key: 'meta', method: 'PUT', path: '/meta', body: settings });
    }, 800);
  },
  importAll(state) {
    // Un import remplace tout : les opérations en attente deviennent inutiles. Il
    // relance une synchro suspendue (l'état a été validé par readBackup).
    if (mode === 'suspended') mode = 'on';
    queue = [];
    enqueue({ key: 'import', method: 'POST', path: '/import', body: state });
  },
};

/** Récupère l'état du serveur et l'applique si rien n'est en attente localement. */
async function pull() {
  if (mode !== 'on' || (await flush()) !== 'ok' || busy()) return;
  const editsBefore = edits;
  let server;
  try {
    server = validate.normalizeState(await api('GET', '/state'));
  } catch (err) {
    if (err instanceof HttpError && err.status === 401) showLogin();
    else setStatus('Hors ligne');
    return;
  }
  // Une modification a pu être faite (voire déjà envoyée) pendant la requête :
  // l'état reçu est peut-être plus ancien qu'elle.
  if (mode !== 'on' || busy() || edits !== editsBefore) return;
  const local = localState();
  if (!local) return;
  // Serveur vidé, ou appareil jamais rattaché : on repasse par setupSync (envoi ou fusion).
  const unsynced = !localStorage.getItem(SYNCED_KEY);
  if (validate.hasData(local) && (!validate.hasData(server) || unsynced)) return start();
  applyServerState(server);
}

async function setupSync() {
  // Les modifications en attente sont des intentions de l'utilisateur : on les envoie
  // avant de comparer l'appareil au serveur (rien n'est appliqué localement ici).
  if (queue.length) {
    mode = 'on';
    if ((await flush()) !== 'ok') return;
  }
  let server;
  try {
    server = validate.normalizeState(await api('GET', '/state'));
  } catch (err) {
    if (err instanceof HttpError && err.status === 401) return showLogin();
    if (err instanceof HttpError && err.status === 503) return setStatus('Serveur non configuré');
    return setStatus(queue.length ? `Hors ligne · ${queue.length} en attente` : 'Hors ligne');
  }
  // Valider avant tout changement de mode : un carnet local invalide ne doit
  // jamais aboutir à son remplacement par l'état du serveur.
  const local = localState();
  if (!local) return;
  const stayLocal = () => {
    mode = 'off';
    queue = [];
    persistQueue();
    setStatus('Non synchronisé (données locales)');
  };
  const summary = `${local.sales.length} vente(s), ${local.stock.length} achat(s)${local.notes.trim() ? ' et des notes' : ''}`;

  if (validate.hasData(local) && !validate.hasData(server)) {
    if (!confirm(`Le serveur est vide. Envoyer ${summary} de cet appareil vers le serveur ?`))
      return stayLocal();
    mode = 'on';
    window.carnetSync.importAll(local);
    if ((await flush()) !== 'ok') return;
    localStorage.setItem(SYNCED_KEY, '1');
    return carnet().toast('Données envoyées au serveur');
  }

  if (validate.hasData(local) && !localStorage.getItem(SYNCED_KEY)) {
    const { state, added } = validate.mergeStates(server, local);
    const additions = added.sales.length + added.stock.length + (added.notes ? 1 : 0);
    // Rien à ajouter (ex. appareil déjà synchronisé avant l'existence du marqueur) :
    // on s'aligne sur le serveur sans poser de question.
    if (
      additions > 0 &&
      !confirm(
        `Cet appareil contient ${summary} jamais synchronisés, et le serveur a déjà des données. ` +
          'Les fusionner ? (rien n’est supprimé ; pour une même vente, la version du serveur est gardée)',
      )
    )
      return stayLocal();
    mode = 'on';
    applyServerState(state);
    if (!additions) return;
    added.sales.forEach(window.carnetSync.pushSale);
    added.stock.forEach(window.carnetSync.pushStock);
    if (added.notes) window.carnetSync.pushMeta();
    return carnet().toast(
      `Fusion : ${added.sales.length} vente(s) et ${added.stock.length} achat(s) ajoutés`,
    );
  }

  mode = 'on';
  await pull();
}

/** Démarre la synchro ; une erreur imprévue ne doit pas rester silencieuse. */
const start = () =>
  setupSync().catch((err) => {
    console.error(err);
    setStatus('Erreur de synchro');
  });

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
  } catch (e) {
    err.textContent = e instanceof HttpError ? e.message : 'Serveur injoignable';
    return;
  }
  await start();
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
  else if (mode === 'starting' && !$('#lmodal')?.classList.contains('open')) start();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && mode === 'on') pull();
});

start();
