// Serveur de développement local : sert public/ et l'API (/api/*) sur le même port.
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { createAppFromEnv } from './src/runtime.js';
import { DEFAULT_DATABASE_URL } from './src/db.js';

const port = Number(process.env.PORT) || 3000;
const api = await createAppFromEnv();

const app = new Hono();
app.route('/', api);
app.use('/*', serveStatic({ root: './public' }));

if (!process.env.APP_PASSWORD || !process.env.SESSION_SECRET)
  console.warn('⚠ APP_PASSWORD / SESSION_SECRET absents : copie .env.example vers .env');

serve({ fetch: app.fetch, port }, () => {
  console.log(`Carnet de ventes : http://localhost:${port}`);
  console.log(`Base : ${process.env.DATABASE_URL || DEFAULT_DATABASE_URL}`);
});
