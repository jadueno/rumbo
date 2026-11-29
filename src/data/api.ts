import type { KdfParams, Sealed } from "./crypto";
import { getStoredToken, notifyUnauthorized } from "./auth";

// Usa el mismo host desde el que se cargó la página (localhost, IP de LAN o de Tailscale) en vez de "localhost"
// fijo, que en el móvil apuntaría al propio móvil y no al Mac que sirve el backend.
export const API_URL = import.meta.env.VITE_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001`;

export class ApiError extends Error {
  readonly status: number;
  readonly body: Record<string, unknown>;
  constructor(message: string, status: number, body: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

/** Las rutas de entrar avisan de sus 401 como un error normal del formulario, no como una sesión caducada. */
const SIGN_IN_PATHS = ["/auth/login", "/auth/recovery-key", "/auth/recover", "/auth/password", "/auth/delete"];

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new ApiError("No hay conexión con el servidor. Revisa tu conexión y vuelve a intentarlo.", 0);
  }
  if (res.status === 401 && !SIGN_IN_PATHS.includes(path)) notifyUnauthorized();
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new ApiError(typeof body.error === "string" ? body.error : `Error ${res.status}`, res.status, body);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });

/** Lo que devuelve el servidor al entrar: el token y la clave de datos envuelta. */
export interface SignedIn {
  token: string;
  email: string;
  kdf: KdfParams;
  wrappedKey: Sealed;
}

export interface StoredVault extends Sealed {
  version: number;
}

export interface NewCredentials {
  auth: string;
  kdf: KdfParams;
  wrappedKey: Sealed;
}

export const api = {
  kdfFor: (email: string) => post<{ kdf: KdfParams }>("/auth/params", { email }).then((r) => r.kdf),
  register: (body: NewCredentials & { email: string; recoveryAuth: string; recoveryKey: Sealed; vault: Sealed }) => post<SignedIn>("/auth/register", body),
  login: (email: string, auth: string) => post<SignedIn>("/auth/login", { email, auth }),
  recoveryKey: (email: string, recoveryAuth: string) => post<{ recoveryKey: Sealed }>("/auth/recovery-key", { email, recoveryAuth }).then((r) => r.recoveryKey),
  recover: (body: NewCredentials & { email: string; recoveryAuth: string }) => post<SignedIn>("/auth/recover", body),
  changePassword: (body: NewCredentials & { currentAuth: string }) => post<SignedIn>("/auth/password", body),
  deleteAccount: (auth: string) => post<void>("/auth/delete", { auth }),
  getVault: () => request<StoredVault>("/vault"),
  /** Guarda la bóveda; con 409, `body.vault` trae la que guardó otro dispositivo antes. */
  saveVault: (vault: Sealed, version: number) => request<{ version: number }>("/vault", { method: "PUT", body: JSON.stringify({ ...vault, version }) }),
};
