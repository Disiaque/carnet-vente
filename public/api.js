// Appels à l'API (/api), partagés par sync.js, compte.js et admin.js.

export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Délai maximal d'une requête : un réseau mobile qui ne répond plus ne doit pas
// bloquer l'app indéfiniment (l'erreur mène à l'écran « Pas de connexion »).
const TIMEOUT = (path) => (path === '/import' ? 120_000 : 20_000);

export async function api(method, path, body) {
  const res = await fetch('/api' + path, {
    method,
    signal: AbortSignal.timeout(TIMEOUT(path)),
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(res.status, data.error || res.statusText, data.code);
  return data;
}

/** Ferme la session serveur ; renvoie faux si le serveur n'a pas pu être joint. */
export const logout = () =>
  api('POST', '/auth/logout').then(
    () => true,
    (err) => err instanceof HttpError && err.status < 500, // déjà déconnecté : rien à fermer
  );

/** Message d'erreur à afficher à l'utilisateur. */
export const errorText = (err) =>
  err instanceof HttpError || !(err instanceof TypeError || err?.name === 'TimeoutError')
    ? err?.message || 'Erreur inattendue'
    : 'Serveur injoignable'; // fetch rejette en TypeError hors ligne, TimeoutError au délai
