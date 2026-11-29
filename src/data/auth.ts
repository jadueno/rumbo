/**
 * La sesión en este dispositivo: el token (localStorage) y la clave de datos (IndexedDB). La clave se guarda como
 * CryptoKey no extraíble: el navegador la usa para descifrar, pero ni un script de la página puede sacar sus bytes.
 * Así no hay que escribir la contraseña cada vez que se abre la app. Cerrar sesión borra las dos cosas.
 */

const TOKEN_KEY = "rumbo_session_token";
const EMAIL_KEY = "rumbo_session_email";
const DB = "rumbo";
const STORE = "keys";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredEmail(): string | null {
  return localStorage.getItem(EMAIL_KEY);
}

export function storeSession(token: string, email: string): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(EMAIL_KEY, email);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = run(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Sin IndexedDB (navegación privada en algunos navegadores, tests) la clave vive solo en memoria: hay que volver a
// entrar al recargar, pero todo lo demás funciona.
let memoryKey: CryptoKey | null = null;
const hasIndexedDb = () => typeof indexedDB !== "undefined";

export async function storeDataKey(key: CryptoKey): Promise<void> {
  memoryKey = key;
  if (hasIndexedDb()) await withStore("readwrite", (s) => s.put(key, "data")).catch(() => {});
}

export async function getDataKey(): Promise<CryptoKey | null> {
  if (memoryKey) return memoryKey;
  if (!hasIndexedDb()) return null;
  memoryKey = ((await withStore<CryptoKey | undefined>("readonly", (s) => s.get("data")).catch(() => undefined)) ?? null) as CryptoKey | null;
  return memoryKey;
}

export async function clearSession(): Promise<void> {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(EMAIL_KEY);
  memoryKey = null;
  if (hasIndexedDb()) await withStore("readwrite", (s) => s.delete("data")).catch(() => {});
}

/** Cualquier petición que reciba un 401 (sesión caducada o cerrada desde otro dispositivo) avisa aquí: App.tsx
 * vuelve a enseñar la pantalla de entrar. */
type UnauthorizedListener = () => void;
let unauthorizedListener: UnauthorizedListener | null = null;

export function onUnauthorized(listener: UnauthorizedListener | null): void {
  unauthorizedListener = listener;
}

export function notifyUnauthorized(): void {
  unauthorizedListener?.();
}
