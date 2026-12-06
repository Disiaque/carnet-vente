// Panneau admin (ADR-0012) : gestion des comptes vendeurs, sans accès à leurs données.
import { api, errorText, HttpError, logout } from './api.js';
import { changePassword, el } from './compte.js';
import { newCredentials, randomCode } from './crypto.js';

const $ = (s) => document.querySelector(s);

/** Mot de passe provisoire : 16 caractères aléatoires (80 bits), lisibles. */
const tempPassword = () => randomCode(16);

function showSecret(email, password) {
  const box = $('#secret');
  box.replaceChildren(
    el('div', {
      className: 'sub',
      textContent: `Mot de passe provisoire de ${email} (affiché une seule fois) :`,
    }),
    el('div', { className: 'secret', textContent: password }),
  );
  box.classList.remove('hide');
}

/** Désactive l'élément pendant l'action ; affiche l'erreur éventuelle. */
async function guarded(target, action) {
  target.disabled = true;
  try {
    await action();
  } catch (err) {
    alert(errorText(err));
  } finally {
    target.disabled = false;
  }
}

/** Bouton d'action sur un compte ; la liste est rechargée après l'action. */
function button(label, className, onClick) {
  const b = el('button', { className, textContent: label });
  b.onclick = () =>
    guarded(b, async () => {
      if ((await onClick()) !== false) await load();
    });
  return b;
}

const fmtDate = (iso) => new Date(iso).toLocaleDateString('fr-FR');

function userRow(u) {
  const row = el('div', { className: 'user' });
  const info = el('div', {}, [u.email]);
  const tag = (text, cls = '') => el('span', { className: 'tag ' + cls, textContent: text });
  if (u.role === 'admin') info.append(tag('admin'));
  if (u.status === 'suspendu') info.append(tag('suspendu', 'ko'));
  if (u.mustSetup) info.append(tag('1re connexion en attente'));
  info.append(el('div', { className: 'sub', textContent: `créé le ${fmtDate(u.createdAt)}` }));
  row.append(info);
  if (u.role === 'admin') return row; // les admins se gèrent en ligne de commande

  const actions = el('div', { className: 'row' });
  const act = (path, method = 'POST', body) => api(method, `/admin/users/${u.id}${path}`, body);
  actions.append(
    u.status === 'actif'
      ? button('Suspendre', 'btn g', async () => {
          if (
            !confirm(
              `Suspendre ${u.email} ? Ses appareils sont déconnectés ; ses données sont gardées.`,
            )
          )
            return false;
          await act('/suspend');
        })
      : button('Réactiver', 'btn g', async () => {
          await act('/reactivate');
        }),
    button('Réinitialiser', 'btn g', async () => {
      if (
        !confirm(
          `Réinitialiser ${u.email} ? Son carnet sera DÉFINITIVEMENT EFFACÉ (il est chiffré avec son mot de passe). ` +
            'À n’utiliser que si la personne a perdu son mot de passe ET sa clé de secours. ' +
            'Rien n’est gardé sur son téléphone : seule une sauvegarde JSON de sa part permettra de restaurer son carnet.',
        )
      )
        return false;
      const password = tempPassword();
      await act('/reset', 'POST', await newCredentials(password));
      showSecret(u.email, password);
    }),
    button('Supprimer', 'btn d', async () => {
      const typed = prompt(
        `Supprimer définitivement ${u.email} et toutes ses données ? Tape son e-mail pour confirmer.`,
      );
      if (typed === null) return false;
      if (typed.trim().toLowerCase() !== u.email) {
        alert('E-mail différent : rien n’a été supprimé.');
        return false;
      }
      await act('', 'DELETE');
    }),
  );
  row.append(actions);
  return row;
}

async function load() {
  const users = await api('GET', '/admin/users');
  $('#users').replaceChildren(...users.map(userRow));
}

$('#add').addEventListener('submit', (event) => {
  event.preventDefault();
  const email = $('#email').value.trim().toLowerCase();
  guarded($('#add button'), async () => {
    const password = tempPassword();
    await api('POST', '/admin/users', { email, ...(await newCredentials(password)) });
    $('#email').value = '';
    showSecret(email, password);
    await load();
  });
});

$('#pass').onclick = async () => {
  if (await changePassword()) alert('Mot de passe changé ; tes autres sessions sont fermées.');
};
$('#logout').onclick = async () => {
  await logout();
  location.assign('/');
};

try {
  const me = await api('GET', '/auth/me');
  if (me.role !== 'admin') location.assign('/');
  $('#me').textContent = me.email;
  await load();
} catch (err) {
  if (err instanceof HttpError && err.status === 401) location.assign('/');
  else $('#users').textContent = errorText(err);
}
