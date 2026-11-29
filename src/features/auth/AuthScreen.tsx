import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "../../components/Button";
import { Field, inputClass } from "../../components/Field";
import { BrandMark } from "../../components/BrandMark";
import { login, MIN_PASSWORD_LENGTH, recover, register } from "../../data/account";
import { isRecoveryCode } from "../../data/crypto";
import { track } from "../../data/analytics";
import { Link } from "../../components/Link";

export type AuthMode = "login" | "register" | "recover";

/**
 * Entrar, crear la cuenta o recuperarla. Pantalla completa, sin nada detrás: no tiene sentido dejar entrever datos
 * financieros detrás de un formulario. Al crear la cuenta, antes de entrar, enseña el código de recuperación.
 */
export function AuthScreen({ initialMode = "login", onAuthenticated }: { initialMode?: AuthMode; onAuthenticated: () => void }) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);

  if (recoveryCode) return <RecoveryCodeStep code={recoveryCode} onDone={onAuthenticated} />;

  return (
    <Shell>
      {mode === "login" && <LoginForm onDone={onAuthenticated} onMode={setMode} />}
      {mode === "register" && <RegisterForm onDone={setRecoveryCode} onMode={setMode} />}
      {mode === "recover" && <RecoverForm onDone={onAuthenticated} onMode={setMode} />}
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell flex min-h-screen items-center justify-center p-4">
      <div
        className="w-full max-w-sm rounded-[1.75rem] border border-[var(--border)] p-8 shadow-float"
        style={{ backgroundColor: "color-mix(in srgb, var(--surface-1) 92%, transparent)" }}
      >
        <Link to="/" className="mb-6 flex flex-col items-center gap-2 text-center">
          <BrandMark size="md" />
          <span className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">Rumbo</span>
        </Link>
        {children}
      </div>
    </div>
  );
}

/** Estado común de los formularios: enviando, error y el envío con su mensaje de espera. */
function useSubmit(run: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await run();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Algo ha fallado. Inténtalo otra vez.");
      setBusy(false);
    }
  }
  return { busy, error, onSubmit };
}

function ErrorText({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-sm text-[var(--status-critical)]">
      {error}
    </p>
  ) : null;
}

const textLink = "font-semibold text-[var(--text-primary)] underline underline-offset-2";

function LoginForm({ onDone, onMode }: { onDone: () => void; onMode: (mode: AuthMode) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, onSubmit } = useSubmit(async () => {
    await login(email.trim(), password);
    track("login");
    onDone();
  });
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <p className="text-center text-sm text-[var(--text-secondary)]">Entra para ver tu economía</p>
      <Field label="Email">
        <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoFocus autoComplete="username" required />
      </Field>
      <Field label="Contraseña">
        <input type="password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      </Field>
      <ErrorText error={error} />
      <Button type="submit" tone="ink" disabled={busy} className="w-full">
        {busy ? "Abriendo tus datos…" : "Entrar"}
      </Button>
      <div className="flex flex-col gap-2 text-center text-sm text-[var(--text-secondary)]">
        <span>
          ¿Aún no tienes cuenta?{" "}
          <button type="button" className={textLink} onClick={() => onMode("register")}>
            Crea una gratis
          </button>
        </span>
        <button type="button" className="text-[var(--text-muted)] underline underline-offset-2" onClick={() => onMode("recover")}>
          He olvidado la contraseña
        </button>
      </div>
    </form>
  );
}

function RegisterForm({ onDone, onMode }: { onDone: (recoveryCode: string) => void; onMode: (mode: AuthMode) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [accepted, setAccepted] = useState(false);
  const { busy, error, onSubmit } = useSubmit(async () => {
    if (password !== repeat) throw new Error("Las contraseñas no coinciden");
    const { recoveryCode } = await register(email.trim(), password);
    track("signup");
    onDone(recoveryCode);
  });
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <p className="text-center text-sm text-[var(--text-secondary)]">
        Tus datos se cifran en este dispositivo con tu contraseña. Nadie más puede leerlos, ni nosotros.
      </p>
      <Field label="Email">
        <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoFocus autoComplete="username" required />
      </Field>
      <Field label={`Contraseña (mínimo ${MIN_PASSWORD_LENGTH} caracteres)`}>
        <input
          type="password"
          className={inputClass}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
      </Field>
      <Field label="Repite la contraseña">
        <input type="password" className={inputClass} value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" required />
      </Field>
      <label className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
        <input type="checkbox" className="mt-0.5" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required />
        <span>
          Acepto las{" "}
          <Link to="/condiciones" className={textLink} target="_blank">
            condiciones
          </Link>{" "}
          y la{" "}
          <Link to="/privacidad" className={textLink} target="_blank">
            política de privacidad
          </Link>
          .
        </span>
      </label>
      <ErrorText error={error} />
      <Button type="submit" tone="ink" disabled={busy || !accepted} className="w-full">
        {busy ? "Creando tu cuenta cifrada…" : "Crear cuenta"}
      </Button>
      <p className="text-center text-sm text-[var(--text-secondary)]">
        ¿Ya tienes cuenta?{" "}
        <button type="button" className={textLink} onClick={() => onMode("login")}>
          Entra
        </button>
      </p>
    </form>
  );
}

function RecoveryCodeStep({ code, onDone }: { code: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  function download() {
    const text = `Código de recuperación de Rumbo\n\n${code}\n\nSirve para volver a entrar si olvidas la contraseña. Sin él y sin la contraseña, nadie puede recuperar tus datos.\nGuárdalo en un sitio seguro y no lo compartas.\n`;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "rumbo-codigo-de-recuperacion.txt" });
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <Shell>
      <div className="flex flex-col gap-4">
        <h1 className="text-center text-lg font-bold text-[var(--text-primary)]">Guarda tu código de recuperación</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Tus datos van cifrados con tu contraseña. Si la olvidas, este código es <b>la única forma</b> de volver a entrar: nosotros no
          podemos recuperarlos. Solo lo verás ahora.
        </p>
        {/* Cada grupo de 4 en un bloque: al partir la línea, nunca se corta un grupo por la mitad. */}
        <p className="rounded-2xl border border-[var(--border)] bg-[var(--gridline)] p-4 text-center font-mono text-base font-semibold tracking-wide text-[var(--text-primary)]">
          {code.split("-").map((group, i) => (
            <span key={i} className="inline-block whitespace-nowrap">
              {i > 0 && "-"}
              {group}
            </span>
          ))}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="tint"
            tone="neutral"
            className="flex-1"
            onClick={() => navigator.clipboard?.writeText(code).then(() => setCopied(true))}
          >
            {copied ? "Copiado" : "Copiar"}
          </Button>
          <Button type="button" variant="tint" tone="neutral" className="flex-1" onClick={download}>
            Descargar
          </Button>
        </div>
        <label className="flex items-start gap-2 text-sm text-[var(--text-secondary)]">
          <input type="checkbox" className="mt-1" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          Lo he guardado en un sitio seguro (un gestor de contraseñas, una foto o en papel).
        </label>
        <Button type="button" tone="ink" disabled={!saved} onClick={onDone} className="w-full">
          Empezar
        </Button>
      </div>
    </Shell>
  );
}

function RecoverForm({ onDone, onMode }: { onDone: () => void; onMode: (mode: AuthMode) => void }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, onSubmit } = useSubmit(async () => {
    if (!isRecoveryCode(code)) throw new Error("El código de recuperación tiene 32 letras y números (puedes escribirlo con o sin guiones).");
    await recover(email.trim(), code, password);
    track("recover");
    onDone();
  });
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <p className="text-center text-sm text-[var(--text-secondary)]">
        Con el código de recuperación que guardaste al crear la cuenta puedes poner otra contraseña sin perder nada.
      </p>
      <Field label="Email">
        <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoFocus autoComplete="username" required />
      </Field>
      <Field label="Código de recuperación">
        <input className={`${inputClass} font-mono`} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} required />
      </Field>
      <Field label={`Contraseña nueva (mínimo ${MIN_PASSWORD_LENGTH} caracteres)`}>
        <input
          type="password"
          className={inputClass}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          minLength={MIN_PASSWORD_LENGTH}
          required
        />
      </Field>
      <ErrorText error={error} />
      <Button type="submit" tone="ink" disabled={busy} className="w-full">
        {busy ? "Recuperando…" : "Poner contraseña nueva"}
      </Button>
      <p className="text-center text-xs text-[var(--text-muted)]">
        ¿No tienes el código? Sin él y sin la contraseña no hay forma de abrir tus datos: están cifrados y nadie más tiene la llave.
      </p>
      <button type="button" className="text-center text-sm text-[var(--text-secondary)] underline underline-offset-2" onClick={() => onMode("login")}>
        Volver a entrar
      </button>
    </form>
  );
}
