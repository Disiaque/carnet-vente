// Point d'entrée Vercel Functions (runtime Node.js). vercel.json réécrit /api/* vers ici ;
// l'URL d'origine est conservée, donc les routes /api/... de src/app.js s'appliquent.
import { createAppFromEnv } from '../src/runtime.js';

const appPromise = createAppFromEnv(); // migrations jouées une fois par instance
const handler = async (request) => (await appPromise).fetch(request);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const DELETE = handler;
