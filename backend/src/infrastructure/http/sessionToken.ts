import { createHmac, timingSafeEqual } from "node:crypto";

// 30 días: una app de uso diario no debería pedir la contraseña a cada rato. Cambiar la contraseña (o recuperar la
// cuenta) sube la versión de sesión del usuario y deja sin valor todos los tokens anteriores.
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export interface Session {
  userId: string;
  sessionVersion: number;
}

/** Token firmado (HMAC-SHA256) con el usuario, su versión de sesión y la caducidad: nada que guardar en el servidor. */
export function createSessionToken(session: Session, secret: string, now = Date.now()): string {
  const payload = `${session.userId}.${session.sessionVersion}.${now + SESSION_DURATION_MS}`;
  return Buffer.from(`${payload}.${sign(payload, secret)}`).toString("base64url");
}

/** La sesión del token si la firma es buena y no ha caducado. La versión la comprueba quien lo usa contra la base. */
export function verifySessionToken(token: string, secret: string, now = Date.now()): Session | null {
  const parts = Buffer.from(token, "base64url").toString().split(".");
  if (parts.length !== 4) return null;
  const [userId, version, expires, signature] = parts as [string, string, string, string];
  const expected = Buffer.from(sign(`${userId}.${version}.${expires}`, secret));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  if (!(Number(expires) > now)) return null;
  const sessionVersion = Number(version);
  return Number.isInteger(sessionVersion) ? { userId, sessionVersion } : null;
}
