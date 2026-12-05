import { createHash, timingSafeEqual } from 'node:crypto';
import { getSignedCookie, setSignedCookie, deleteCookie } from 'hono/cookie';

// Accès protégé par un mot de passe unique (APP_PASSWORD). La session est un cookie
// signé (SESSION_SECRET) contenant sa date d'expiration.

export const COOKIE = 'carnet_session';
const MAX_AGE = 90 * 24 * 3600; // 90 jours

const digest = (value) => createHash('sha256').update(String(value)).digest();
export const passwordMatches = (given, expected) =>
  typeof given === 'string' && timingSafeEqual(digest(given), digest(expected));

const isHttps = (c) =>
  c.req.header('x-forwarded-proto') === 'https' || new URL(c.req.url).protocol === 'https:';

export async function openSession(c, secret) {
  const expires = Date.now() + MAX_AGE * 1000;
  await setSignedCookie(c, COOKIE, String(expires), secret, {
    path: '/',
    httpOnly: true,
    secure: isHttps(c),
    sameSite: 'Lax',
    maxAge: MAX_AGE,
  });
}

export function closeSession(c) {
  deleteCookie(c, COOKIE, { path: '/', secure: isHttps(c) });
}

export async function hasSession(c, secret) {
  const value = await getSignedCookie(c, secret, COOKIE);
  return typeof value === 'string' && Number(value) > Date.now();
}
