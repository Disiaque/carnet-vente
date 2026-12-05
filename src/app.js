import { Hono } from 'hono';
import { csrf } from 'hono/csrf';
import { HTTPException } from 'hono/http-exception';
import { isValidSale, isValidStock, normalizeMeta, normalizeState } from '../public/validate.js';
import { createStore } from './store.js';
import { closeSession, hasSession, openSession, passwordMatches } from './auth.js';

/**
 * API du carnet, montée sous /api. Indépendante de l'hébergement : utilisée par
 * server.js (local) et api/index.js (Vercel).
 * @param {{ db: import('@libsql/client').Client, password?: string, secret?: string }} options
 */
export function createApp({ db, password, secret }) {
  const store = createStore(db);
  const app = new Hono().basePath('/api');
  const configured = Boolean(password && secret);

  app.use(csrf());
  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    console.error(err);
    return c.json({ error: 'Erreur interne du serveur' }, 500);
  });
  app.notFound((c) => c.json({ error: 'Route inconnue' }, 404));

  const readJson = async (c) => {
    try {
      return await c.req.json();
    } catch {
      return undefined;
    }
  };

  app.get('/health', (c) => c.json({ ok: true }));

  app.post('/login', async (c) => {
    if (!configured) return c.json({ error: 'APP_PASSWORD et SESSION_SECRET non configurés' }, 503);
    const body = await readJson(c);
    if (!passwordMatches(body?.password, password))
      return c.json({ error: 'Mot de passe incorrect' }, 401);
    await openSession(c, secret);
    return c.json({ ok: true });
  });

  app.post('/logout', (c) => {
    closeSession(c);
    return c.json({ ok: true });
  });

  // Tout ce qui suit exige une session valide.
  app.use('*', async (c, next) => {
    if (!configured) return c.json({ error: 'APP_PASSWORD et SESSION_SECRET non configurés' }, 503);
    if (!(await hasSession(c, secret))) return c.json({ error: 'Connexion requise' }, 401);
    await next();
  });

  app.get('/state', async (c) => c.json(await store.getState()));

  const collection = (path, table, isValid) => {
    app.put(`/${path}/:id`, async (c) => {
      const row = await readJson(c);
      if (!isValid(row) || String(row.id) !== c.req.param('id'))
        return c.json({ error: 'Données invalides' }, 400);
      await store.put(table, row);
      return c.json({ ok: true });
    });
    app.delete(`/${path}/:id`, async (c) => {
      const id = Number(c.req.param('id'));
      if (!Number.isSafeInteger(id)) return c.json({ error: 'Identifiant invalide' }, 400);
      await store.remove(table, id);
      return c.json({ ok: true });
    });
  };
  collection('sales', 'sales', isValidSale);
  collection('stock', 'stock', isValidStock);

  app.put('/meta', async (c) => {
    const meta = normalizeMeta(await readJson(c));
    if (!meta) return c.json({ error: 'Données invalides' }, 400);
    await store.putMeta(meta);
    return c.json({ ok: true });
  });

  app.post('/import', async (c) => {
    let state;
    try {
      state = normalizeState(await readJson(c));
    } catch (err) {
      return c.json({ error: err.message }, 400);
    }
    await store.replaceAll(state);
    return c.json({ ok: true, sales: state.sales.length, stock: state.stock.length });
  });

  return app;
}
