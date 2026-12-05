// Point d'entrée Vercel Functions (runtime Node.js). vercel.json réécrit /api/* vers ici ;
// l'URL d'origine est conservée, donc les routes /api/... de src/app.js s'appliquent.
import { createAppFromEnv } from '../src/runtime.js';

// Migrations jouées une fois par instance ; en cas d'échec (ex. base injoignable au
// démarrage à froid), on réessaie à la requête suivante au lieu de rester en erreur.
let appPromise;
const handler = async (request) => {
  appPromise ??= createAppFromEnv().catch((err) => {
    appPromise = undefined;
    throw err;
  });
  return (await appPromise).fetch(request);
};

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const DELETE = handler;
