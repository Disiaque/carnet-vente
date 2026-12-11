import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { csrf } from 'hono/csrf';
import { HTTPException } from 'hono/http-exception';
import { MAX_BYTES, MAX_RECORDS, createStore } from './store.js';
import { createLimiter, createSessions, fakeSalt, hashMatches } from './auth.js';
import { createUsers, isEmail, normalizeEmail } from './users.js';

/**
 * API du carnet, montée sous /api. Indépendante de l'hébergement : utilisée par
 * server.js (local) et api/index.js (Vercel).
 *
 * Comptes multiples (ADR-0012) et chiffrement de bout en bout (ADR-0013) : le serveur
 * reçoit des clés dérivées et des blobs chiffrés, jamais de mot de passe ni de donnée
 * en clair. Il ne valide donc que l'enveloppe ; la validation métier (validate.js) se
 * fait dans le navigateur avant chiffrement.
 * @param {{ db: import('@libsql/client').Client, secret?: string }} options
 */
export function createApp({ db, secret }) {
  const store = createStore(db);
  const users = createUsers(db);
  const sessions = createSessions(db);
  const limiter = createLimiter(db);
  const app = new Hono().basePath('/api');

  app.use(csrf());
  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    console.error(err);
    return c.json({ error: 'Erreur interne du serveur' }, 500);
  });
  app.notFound((c) => c.json({ error: 'Route inconnue' }, 404));

  const tooLarge = (c) => c.json({ error: 'Requête trop volumineuse' }, 413);
  const limits = {
    import: bodyLimit({ maxSize: 16 * 1024 * 1024, onError: tooLarge }),
    other: bodyLimit({ maxSize: 2 * 1024 * 1024, onError: tooLarge }),
  };
  app.use('*', (c, next) => limits[c.req.path.endsWith('/import') ? 'import' : 'other'](c, next));

  const readJson = async (c) => {
    try {
      const body = await c.req.json();
      return body && typeof body === 'object' ? body : {};
    } catch {
      return {};
    }
  };
  const invalid = (c) => c.json({ error: 'Données invalides' }, 400);
  const full = (c) =>
    c.json(
      {
        error: `Carnet plein (${MAX_RECORDS} enregistrements et ${MAX_BYTES / 1024 / 1024} Mo au plus)`,
      },
      413,
    );
  const tooMany = (c) => c.json({ error: 'Trop de tentatives, réessaie dans 15 minutes' }, 429);

  // Contrôle d'enveloppe : base64 d'une longueur donnée (ou bornée pour les blobs).
  const B64 = /^[A-Za-z0-9+/]*={0,2}$/;
  const b64 = (v, bytes) =>
    typeof v === 'string' && B64.test(v) && Buffer.from(v, 'base64').length === bytes;
  const isKey = (v) => b64(v, 32); // authKey, recAuth
  const isSalt = (v) => b64(v, 16);
  const isWrapped = (v) => b64(v, 12 + 32 + 16); // iv + DEK + tag
  // Une vente ou un achat chiffré pèse moins de 64 Ko (textes bornés par validate.js) ;
  // la méta (notes) peut atteindre 1,5 Mo.
  const isBlob = (v, max = 64 * 1024) => typeof v === 'string' && v.length <= max && B64.test(v);
  const isMetaBlob = (v) => isBlob(v, 1536 * 1024);
  const isId = (v) => Number.isSafeInteger(v) && v > 0;

  app.get('/health', (c) => c.json({ ok: true }));

  app.use('*', async (c, next) => {
    if (!secret) return c.json({ error: 'SESSION_SECRET non configuré' }, 503);
    await next();
  });

  // --- Connexion -------------------------------------------------------------------

  app.post('/auth/prelogin', async (c) => {
    const email = normalizeEmail((await readJson(c)).email);
    if (!isEmail(email)) return invalid(c);
    const user = await users.byEmail(email);
    return c.json({ salt: user?.salt ?? fakeSalt(secret, email) });
  });

  app.post('/auth/login', async (c) => {
    const body = await readJson(c);
    const email = normalizeEmail(body.email);
    if (!isEmail(email)) return invalid(c);
    if (await limiter.attempt(c, email)) return tooMany(c);
    const user = await users.byEmail(email);
    if (!user || !hashMatches(body.authKey, user.auth_hash))
      return c.json({ error: 'E-mail ou mot de passe incorrect' }, 401);
    if (user.status !== 'actif') return c.json({ error: 'Compte suspendu' }, 403);
    await limiter.succeed(c, email);
    await sessions.open(c, user.id);
    return c.json(me(user));
  });

  app.post('/auth/logout', async (c) => {
    await sessions.close(c);
    return c.json({ ok: true });
  });

  const me = (u) => ({
    id: Number(u.id),
    email: u.email,
    role: u.role,
    mustSetup: Boolean(u.must_setup),
    setupAt: u.setup_at,
    salt: u.salt,
    wrappedDekPwd: u.wrapped_dek_pwd,
  });

  // Mot de passe oublié : la clé de secours prouve l'identité et débloque la DEK.
  // Renvoie { denied: réponse } ou { user, email }.
  const recoverable = async (c, body) => {
    const email = normalizeEmail(body.email);
    if (!isEmail(email)) return { denied: invalid(c) };
    if (await limiter.attempt(c, email)) return { denied: tooMany(c) };
    const user = await users.byEmail(email);
    if (!user || user.status !== 'actif' || !hashMatches(body.recAuth, user.rec_hash))
      return { denied: c.json({ error: 'E-mail ou clé de secours incorrect' }, 401) };
    return { user, email };
  };

  app.post('/auth/recover/unlock', async (c) => {
    const r = await recoverable(c, await readJson(c));
    if (r.denied) return r.denied;
    return c.json({ wrappedDekRec: r.user.wrapped_dek_rec });
  });

  app.post('/auth/recover/finish', async (c) => {
    const body = await readJson(c);
    if (!isSalt(body.salt) || !isKey(body.authKey) || !isWrapped(body.wrappedDekPwd))
      return invalid(c);
    const r = await recoverable(c, body);
    if (r.denied) return r.denied;
    await users.setPassword(r.user.id, body);
    await sessions.revoke(r.user.id);
    await limiter.succeed(c, r.email);
    return c.json({ ok: true });
  });

  // --- Session requise -----------------------------------------------------------

  app.use('*', async (c, next) => {
    const user = await sessions.current(c);
    if (!user) return c.json({ error: 'Connexion requise' }, 401);
    c.set('user', user);
    await next();
  });

  app.get('/auth/me', (c) => c.json(me(c.get('user'))));

  app.post('/auth/setup', async (c) => {
    const user = c.get('user');
    const body = await readJson(c);
    if (!user.must_setup) return c.json({ error: 'Compte déjà configuré' }, 409);
    if (
      !isSalt(body.salt) ||
      !isKey(body.authKey) ||
      !isKey(body.recAuth) ||
      !isWrapped(body.wrappedDekPwd) ||
      !isWrapped(body.wrappedDekRec)
    )
      return invalid(c);
    await users.completeSetup(user.id, body);
    // Les sessions ouvertes avec le mot de passe provisoire ne doivent pas survivre.
    await sessions.revoke(user.id, user.tokenHash);
    return c.json({ ok: true });
  });

  // Les actions sensibles redemandent le mot de passe (authKey actuelle).
  const reauth = (c, authKey) =>
    hashMatches(authKey, c.get('user').auth_hash)
      ? null
      : c.json({ error: 'Mot de passe actuel incorrect' }, 401);

  app.post('/auth/password', async (c) => {
    const user = c.get('user');
    const body = await readJson(c);
    const needsDek = user.role === 'vendeur';
    if (
      !isSalt(body.salt) ||
      !isKey(body.authKey) ||
      (needsDek ? !isWrapped(body.wrappedDekPwd) : body.wrappedDekPwd !== undefined)
    )
      return invalid(c);
    const denied = reauth(c, body.oldAuthKey);
    if (denied) return denied;
    await users.setPassword(user.id, body);
    await sessions.revoke(user.id, user.tokenHash);
    return c.json({ ok: true });
  });

  // --- Réservé aux vendeurs configurés --------------------------------------------

  const vendor = async (c, next) => {
    const user = c.get('user');
    if (user.role !== 'vendeur')
      return c.json({ error: 'Réservé aux vendeurs', code: 'admin' }, 403);
    if (user.must_setup)
      return c.json({ error: 'Choisis ton mot de passe pour continuer', code: 'setup' }, 403);
    await next();
  };
  for (const path of ['/state', '/sales/*', '/stock/*', '/meta', '/import', '/auth/recovery-key'])
    app.use(path, vendor);

  app.post('/auth/recovery-key', async (c) => {
    const body = await readJson(c);
    if (!isKey(body.recAuth) || !isWrapped(body.wrappedDekRec)) return invalid(c);
    const denied = reauth(c, body.authKey);
    if (denied) return denied;
    await users.setRecovery(c.get('user').id, body);
    return c.json({ ok: true });
  });

  const uid = (c) => c.get('user').id;

  app.get('/state', async (c) => c.json(await store.getState(uid(c))));

  for (const [path, kind] of [
    ['sales', 'sale'],
    ['stock', 'stock'],
  ]) {
    app.put(`/${path}/:id`, async (c) => {
      const id = Number(c.req.param('id'));
      const { blob } = await readJson(c);
      if (!isId(id) || !isBlob(blob)) return invalid(c);
      if (await store.isFull(uid(c), kind, id, blob)) return full(c);
      await store.put(uid(c), kind, id, blob);
      return c.json({ ok: true });
    });
    app.delete(`/${path}/:id`, async (c) => {
      const id = Number(c.req.param('id'));
      if (!isId(id)) return c.json({ error: 'Identifiant invalide' }, 400);
      await store.remove(uid(c), kind, id);
      return c.json({ ok: true });
    });
  }

  app.put('/meta', async (c) => {
    const { blob } = await readJson(c);
    if (!isMetaBlob(blob)) return invalid(c);
    if (await store.isFull(uid(c), 'meta', null, blob)) return full(c);
    await store.put(uid(c), 'meta', null, blob);
    return c.json({ ok: true });
  });

  app.post('/import', async (c) => {
    const { sales, stock, meta } = await readJson(c);
    const rows = (list) =>
      Array.isArray(list) &&
      list.every((r) => isId(r?.id) && isBlob(r.blob)) &&
      new Set(list.map((r) => r.id)).size === list.length;
    if (!rows(sales) || !rows(stock) || !(meta === null || isMetaBlob(meta))) return invalid(c);
    if (sales.length + stock.length > MAX_RECORDS) return full(c);
    await store.replaceAll(uid(c), { sales, stock, meta });
    return c.json({ ok: true, sales: sales.length, stock: stock.length });
  });

  // --- Administration : gestion des comptes, sans accès aux données ---------------

  app.use('/admin/*', async (c, next) => {
    if (c.get('user').role !== 'admin') return c.json({ error: 'Réservé à l’admin' }, 403);
    await next();
  });

  app.get('/admin/users', async (c) => c.json(await users.list()));

  app.post('/admin/users', async (c) => {
    const body = await readJson(c);
    const email = normalizeEmail(body.email);
    if (!isEmail(email) || !isSalt(body.salt) || !isKey(body.authKey)) return invalid(c);
    if (await users.byEmail(email)) return c.json({ error: 'Cet e-mail existe déjà' }, 409);
    const id = await users.create({
      email,
      role: 'vendeur',
      salt: body.salt,
      authKey: body.authKey,
    });
    return c.json({ ok: true, id }, 201);
  });

  // Cible : un vendeur existant (les admins se gèrent en ligne de commande).
  const target = async (c) => {
    const user = await users.byId(Number(c.req.param('id')));
    return user?.role === 'vendeur' ? user : null;
  };
  const notFound = (c) => c.json({ error: 'Compte introuvable' }, 404);

  for (const [action, status] of [
    ['suspend', 'suspendu'],
    ['reactivate', 'actif'],
  ]) {
    app.post(`/admin/users/:id/${action}`, async (c) => {
      const user = await target(c);
      if (!user) return notFound(c);
      await users.setStatus(user.id, status);
      return c.json({ ok: true });
    });
  }

  app.post('/admin/users/:id/reset', async (c) => {
    const body = await readJson(c);
    if (!isSalt(body.salt) || !isKey(body.authKey)) return invalid(c);
    const user = await target(c);
    if (!user) return notFound(c);
    await users.reset(user.id, body);
    return c.json({ ok: true });
  });

  app.delete('/admin/users/:id', async (c) => {
    const user = await target(c);
    if (!user) return notFound(c);
    await users.remove(user.id);
    return c.json({ ok: true });
  });

  return app;
}
