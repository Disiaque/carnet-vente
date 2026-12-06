// Gestion des comptes admin en ligne de commande (ADR-0012).
//   npm run admin -- create e-mail     crée un admin
//   npm run admin -- password e-mail   change le mot de passe d'un admin
// Les vendeurs se gèrent depuis le panneau admin (/admin.html).
import { MIN_PASSWORD, newCredentials } from '../public/crypto.js';
import { createSessions } from '../src/auth.js';
import { migrate, openDb } from '../src/db.js';
import { createUsers, isEmail, normalizeEmail } from '../src/users.js';

const [command, rawEmail] = process.argv.slice(2);
const email = normalizeEmail(rawEmail);

if (!['create', 'password'].includes(command) || !isEmail(email)) {
  console.error('Usage : npm run admin -- create|password e-mail');
  process.exit(1);
}

/** Lit une saisie sans l'afficher. */
function ask(question) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) return reject(new Error('Terminal interactif requis'));
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          return resolve(value);
        }
        if (ch === '\u0003') process.exit(130); // Ctrl+C
        value = ch === '\u007f' ? value.slice(0, -1) : value + ch;
      }
    };
    stdin.on('data', onData);
  });
}

const db = await openDb();
await migrate(db);
const users = createUsers(db);
const existing = await users.byEmail(email);

if (command === 'create' && existing) {
  console.error('Ce compte existe déjà.');
  process.exit(1);
}
if (command === 'password' && existing?.role !== 'admin') {
  console.error('Aucun admin avec cet e-mail.');
  process.exit(1);
}

const password = await ask('Mot de passe : ');
if (password.length < MIN_PASSWORD) {
  console.error(`Au moins ${MIN_PASSWORD} caractères.`);
  process.exit(1);
}
if ((await ask('Confirmation : ')) !== password) {
  console.error('Les deux saisies diffèrent.');
  process.exit(1);
}

const credentials = await newCredentials(password);
if (command === 'create') {
  await users.create({ email, role: 'admin', ...credentials });
  console.log(`Admin ${email} créé. Connecte-toi sur l'app : tu arriveras sur /admin.html.`);
} else {
  await users.setPassword(existing.id, credentials);
  await createSessions(db).revoke(existing.id);
  console.log('Mot de passe changé ; les sessions de cet admin sont fermées.');
}
