// Compte de l'utilisateur (ADR-0012, ADR-0013) : connexion, première configuration,
// mot de passe oublié, panneau « Mon compte ». La clé de données (DEK) est gardée non
// extractible dans IndexedDB : l'app se recharge sans retaper le mot de passe ; la
// déconnexion l'efface. C'est la seule chose gardée dans le navigateur (ADR-0015).
//
// Utilisé par sync.js (getDek, remember, forget, showLogin, onSignedIn, showAccount) et admin.js.

import { api, errorText, logout } from './api.js';
import {
  MIN_PASSWORD,
  fromPassword,
  fromRecoveryKey,
  newDek,
  newRecoveryKey,
  newSalt,
  unwrapDek,
  wrapDek,
} from './crypto.js';

const $ = (s) => document.querySelector(s);

// --- Clé de données dans IndexedDB -------------------------------------------------

const idb = (mode, run) =>
  new Promise((resolve, reject) => {
    const open = indexedDB.open('carnet-ventes', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('cles');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('cles', mode);
      const req = run(tx.objectStore('cles'));
      tx.oncomplete = () => {
        open.result.close();
        resolve(req.result);
      };
      tx.onerror = () => reject(tx.error);
    };
  });

let dekCache;
export async function getDek() {
  dekCache ??= await idb('readonly', (s) => s.get('dek')).catch(() => undefined);
  return dekCache ?? null;
}
/** Enregistre la clé de données sur l'appareil (appelé par sync.js une fois la connexion acceptée). */
export async function remember(dek) {
  dekCache = dek;
  await idb('readwrite', (s) => s.put(dek, 'dek'));
}
/** Oublie la clé de cet appareil (déconnexion). */
export async function forget() {
  dekCache = undefined;
  await idb('readwrite', (s) => s.delete('dek')).catch(() => {});
}

// --- Fenêtres ------------------------------------------------------------------------

export function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/**
 * Formulaire dans une fenêtre. onSubmit(valeurs) renvoie le résultat, ou lève une
 * erreur affichée sous les champs. Résout null si l'utilisateur annule.
 */
function formModal({ title, intro, fields, submit, cancel = 'Annuler', onSubmit }) {
  return new Promise((resolve) => {
    const inputs = fields.map((f) =>
      el('input', {
        id: 'f-' + f.name,
        name: f.name,
        type: f.type || 'password',
        autocomplete: f.autocomplete || 'off',
        value: f.value || '',
        required: true,
      }),
    );
    const err = el('div', { className: 'sub err' });
    const ok = el('button', {
      className: 'btn',
      type: 'submit',
      style: 'flex:1',
      textContent: submit,
    });
    const buttons = [ok];
    if (cancel)
      buttons.push(el('button', { className: 'btn g', type: 'button', textContent: cancel }));
    const form = el('form', { className: 'sheet' }, [
      el('h2', { textContent: title }),
      ...(intro
        ? [el('div', { className: 'sub', style: 'margin-bottom:10px', textContent: intro })]
        : []),
      ...fields.map((f, i) =>
        el('div', { style: 'margin-bottom:10px' }, [
          el('label', { htmlFor: inputs[i].id, textContent: f.label }),
          inputs[i],
        ]),
      ),
      err,
      el('div', { className: 'row' }, buttons),
    ]);
    const modal = el('div', { className: 'modal lock open' }, [form]);
    const close = (value) => {
      modal.remove();
      resolve(value);
    };
    buttons[1]?.addEventListener('click', () => close(null));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      err.textContent = '';
      ok.disabled = true;
      const label = ok.textContent;
      ok.textContent = 'Patiente…';
      try {
        close(await onSubmit(Object.fromEntries(inputs.map((i) => [i.name, i.value]))));
      } catch (e) {
        err.textContent = errorText(e);
      } finally {
        ok.disabled = false;
        ok.textContent = label;
      }
    });
    document.body.append(modal);
    setTimeout(() => inputs.find((i) => !i.value)?.focus(), 50);
  });
}

/** Affiche une clé de secours ; on ne peut continuer qu'après avoir coché « notée ». */
function showRecoveryKey(key) {
  return new Promise((resolve) => {
    const check = el('input', { type: 'checkbox', style: 'width:auto' });
    const ok = el('button', {
      className: 'btn',
      textContent: 'Continuer',
      disabled: true,
      style: 'flex:1',
    });
    const download = el('button', { className: 'btn g', textContent: 'Télécharger (.txt)' });
    check.onchange = () => (ok.disabled = !check.checked);
    download.onclick = () => {
      const text = `Carnet de ventes — clé de secours\n\n${key}\n\nElle seule permet de retrouver ton carnet si tu oublies ton mot de passe.\n`;
      const a = el('a', {
        href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })),
        download: 'cle-de-secours-carnet.txt',
      });
      a.click();
      URL.revokeObjectURL(a.href);
    };
    const modal = el('div', { className: 'modal lock open' }, [
      el('div', { className: 'sheet' }, [
        el('h2', { textContent: 'Ta clé de secours' }),
        el('div', {
          className: 'sub',
          textContent:
            'Note-la ou télécharge-la et garde-la en lieu sûr. Si tu oublies ton mot de passe, c’est le seul moyen de retrouver ton carnet : ni l’admin ni personne d’autre ne peut le déchiffrer. Elle ne sera plus affichée.',
        }),
        el('div', {
          className: 'secret',
          textContent: key,
          style:
            'font-size:20px;text-align:center;margin:14px 0;padding:12px;border:1px dashed var(--line);border-radius:10px',
        }),
        el(
          'label',
          { style: 'display:flex;gap:8px;align-items:center;color:var(--tx);margin-bottom:10px' },
          [check, 'J’ai noté ma clé de secours en lieu sûr'],
        ),
        el('div', { className: 'row' }, [ok, download]),
      ]),
    ]);
    ok.onclick = () => {
      modal.remove();
      resolve();
    };
    document.body.append(modal);
  });
}

function checkNew(p1, p2) {
  if (p1.length < MIN_PASSWORD) throw new Error(`Au moins ${MIN_PASSWORD} caractères.`);
  if (p1 !== p2) throw new Error('Les deux saisies diffèrent.');
}
const newPasswordFields = [
  {
    name: 'p1',
    label: `Nouveau mot de passe (${MIN_PASSWORD} caractères minimum)`,
    autocomplete: 'new-password',
  },
  { name: 'p2', label: 'Confirme le nouveau mot de passe', autocomplete: 'new-password' },
];

/** Déballe une DEK extractible (pour la ré-envelopper) ; erreur lisible si mauvais mot de passe. */
async function unwrapForRewrap(wrapped, kek, message) {
  try {
    return await unwrapDek(wrapped, kek, true);
  } catch {
    throw new Error(message);
  }
}

/** Sel neuf et clés (authKey, kek) d'un nouveau mot de passe. */
async function freshKeys(password) {
  const salt = newSalt();
  return { salt, ...(await fromPassword(password, salt)) };
}

/** Clés du mot de passe actuel et DEK extractible ; erreur lisible si mauvais mot de passe. */
async function currentKeys(password, message) {
  const me = await api('GET', '/auth/me');
  const { authKey, kek } = await fromPassword(password, me.salt);
  const dek = me.wrappedDekPwd ? await unwrapForRewrap(me.wrappedDekPwd, kek, message) : null;
  return { authKey, dek };
}

// --- Parcours ------------------------------------------------------------------------

/** Premier accès : mot de passe définitif, DEK et clé de secours. Renvoie la DEK, ou null si annulé. */
async function setupAccount() {
  const done = await formModal({
    title: 'Choisis ton mot de passe',
    intro:
      'Premier accès : choisis ton propre mot de passe. Il chiffre ton carnet : personne d’autre, pas même l’admin, ne pourra le lire.',
    fields: newPasswordFields,
    submit: 'Continuer',
    async onSubmit({ p1, p2 }) {
      checkNew(p1, p2);
      const { salt, authKey, kek } = await freshKeys(p1);
      const dek = await newDek();
      const key = newRecoveryKey();
      const rec = await fromRecoveryKey(key);
      const wrappedDekPwd = await wrapDek(dek, kek);
      await api('POST', '/auth/setup', {
        salt,
        authKey,
        wrappedDekPwd,
        wrappedDekRec: await wrapDek(dek, rec.kek),
        recAuth: rec.authKey,
      });
      return { key, dek: await unwrapDek(wrappedDekPwd, kek) };
    },
  });
  if (!done) return null;
  await showRecoveryKey(done.key);
  return done.dek;
}

/**
 * Connexion complète. Renvoie { me, dek }, ou null si la configuration a été annulée.
 * La clé n'est pas enregistrée ici : sync.js le fait, sauf si l'utilisateur renonce
 * (modifications d'un autre compte en attente).
 */
async function signIn(email, password) {
  const { salt } = await api('POST', '/auth/prelogin', { email });
  const { authKey, kek } = await fromPassword(password, salt);
  const me = await api('POST', '/auth/login', { email, authKey });
  await forget(); // la clé d'un éventuel compte précédent ne doit plus servir
  if (me.role === 'admin') {
    location.href = '/admin.html';
    return new Promise(() => {}); // la page change
  }
  if (!me.mustSetup) return { me, dek: await unwrapDek(me.wrappedDekPwd, kek) };
  $('#lmodal')?.classList.remove('open');
  const dek = await setupAccount();
  if (dek) return { me, dek };
  await logout();
  return null;
}

/** Mot de passe oublié : la clé de secours ré-enveloppe la DEK avec un nouveau mot de passe. */
function recover() {
  return formModal({
    title: 'Mot de passe oublié',
    intro:
      'Saisis la clé de secours reçue à ta première connexion, puis choisis un nouveau mot de passe.',
    fields: [
      {
        name: 'email',
        label: 'E-mail',
        type: 'email',
        autocomplete: 'username',
        value: $('#lmail')?.value,
      },
      { name: 'key', label: 'Clé de secours', type: 'text' },
      ...newPasswordFields,
    ],
    submit: 'Changer le mot de passe',
    async onSubmit({ email, key, p1, p2 }) {
      checkNew(p1, p2);
      const rec = await fromRecoveryKey(key);
      const { wrappedDekRec } = await api('POST', '/auth/recover/unlock', {
        email,
        recAuth: rec.authKey,
      });
      const dek = await unwrapForRewrap(wrappedDekRec, rec.kek, 'Clé de secours incorrecte');
      const next = await freshKeys(p1);
      await api('POST', '/auth/recover/finish', {
        email,
        recAuth: rec.authKey,
        salt: next.salt,
        authKey: next.authKey,
        wrappedDekPwd: await wrapDek(dek, next.kek),
      });
      return { email, password: p1 };
    },
  });
}

/** Changement de mot de passe (vendeur ou admin) ; les autres appareils sont déconnectés. */
export function changePassword() {
  return formModal({
    title: 'Changer le mot de passe',
    intro: 'Tes autres appareils seront déconnectés.',
    fields: [
      { name: 'old', label: 'Mot de passe actuel', autocomplete: 'current-password' },
      ...newPasswordFields,
    ],
    submit: 'Changer',
    async onSubmit({ old, p1, p2 }) {
      checkNew(p1, p2);
      const current = await currentKeys(old, 'Mot de passe actuel incorrect');
      const next = await freshKeys(p1);
      await api('POST', '/auth/password', {
        oldAuthKey: current.authKey,
        salt: next.salt,
        authKey: next.authKey,
        ...(current.dek ? { wrappedDekPwd: await wrapDek(current.dek, next.kek) } : {}),
      });
      return true;
    },
  });
}

/** Nouvelle clé de secours (l'ancienne ne marche plus). */
async function renewRecoveryKey() {
  const key = await formModal({
    title: 'Nouvelle clé de secours',
    intro: 'L’ancienne clé ne fonctionnera plus. Confirme avec ton mot de passe.',
    fields: [{ name: 'pwd', label: 'Mot de passe', autocomplete: 'current-password' }],
    submit: 'Générer',
    async onSubmit({ pwd }) {
      const { authKey, dek } = await currentKeys(pwd, 'Mot de passe incorrect');
      const key = newRecoveryKey();
      const rec = await fromRecoveryKey(key);
      await api('POST', '/auth/recovery-key', {
        authKey,
        recAuth: rec.authKey,
        wrappedDekRec: await wrapDek(dek, rec.kek),
      });
      return key;
    },
  });
  if (key) await showRecoveryKey(key);
}

// --- Écran de connexion et panneau « Mon compte » (index.html) -----------------------

let signedIn = () => {};
/** sync.js reçoit le compte connecté et sa clé, puis charge le carnet. */
export const onSignedIn = (callback) => (signedIn = callback);

export function showLogin() {
  const modal = $('#lmodal');
  if (!modal) return;
  modal.classList.add('open');
  setTimeout(() => ($('#lmail').value ? $('#lpass') : $('#lmail')).focus(), 50);
}

async function finishSignIn(email, password) {
  const result = await signIn(email, password);
  $('#lpass').value = '';
  $('#lmodal').classList.remove('open');
  if (!result) return showLogin();
  await signedIn(result.me, result.dek);
}

$('#lform')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const err = $('#lerr');
  const button = $('#lform button[type=submit]');
  err.textContent = '';
  button.disabled = true;
  try {
    await finishSignIn($('#lmail').value.trim(), $('#lpass').value);
  } catch (e) {
    err.textContent = errorText(e);
  } finally {
    button.disabled = false;
  }
});

$('#lforgot')?.addEventListener('click', async () => {
  $('#lmodal').classList.remove('open');
  const done = await recover();
  if (!done) return showLogin();
  $('#lmail').value = done.email;
  try {
    await finishSignIn(done.email, done.password);
  } catch (e) {
    showLogin();
    $('#lerr').textContent = errorText(e);
  }
});

$('#cpass')?.addEventListener('click', async () => {
  if (await changePassword()) window.carnet?.toast('Mot de passe changé');
});
$('#crec')?.addEventListener('click', renewRecoveryKey);

/** Panneau « Mon compte » (appelé par sync.js au chargement) : e-mail et date de configuration (ADR-0013). */
export function showAccount(me) {
  $('#cmail').textContent = me.email;
  $('#csetup').textContent = me.setupAt
    ? ` (le ${new Date(me.setupAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })})`
    : '';
}
