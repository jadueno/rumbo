import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "../../components/Button";
import { useConfirm } from "../../components/ConfirmProvider";
import { Field, inputClass } from "../../components/Field";
import { changePassword, deleteAccount, logout, MIN_PASSWORD_LENGTH } from "../../data/account";
import { getStoredEmail } from "../../data/auth";
import type { FinancialData } from "../../data/useFinancialData";
import { track } from "../../data/analytics";
import { downloadCopy, readCopy } from "./copyFile";

/** Contenido del modal «Tu cuenta»: copias, contraseña, borrar la cuenta y cerrar sesión. */
export function AccountSettings({ data, onSignedOut }: { data: FinancialData; onSignedOut: () => void }) {
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-[var(--text-secondary)]">
        Has entrado como <b className="text-[var(--text-primary)]">{getStoredEmail()}</b>. Tus datos se guardan cifrados con tu contraseña:
        en el servidor solo hay un bloque que nadie puede leer.
      </p>
      <Copies data={data} />
      <ChangePassword />
      <Section title="Cerrar sesión" description="Borra de este dispositivo la sesión y la llave de tus datos. Tus datos siguen guardados en tu cuenta.">
        <div>
          <Button
            variant="tint"
            tone="neutral"
            onClick={async () => {
              await logout();
              onSignedOut();
            }}
          >
            Cerrar sesión
          </Button>
        </div>
      </Section>
      <Section title="Cookies" description="Contamos visitas sin cookies; con tu permiso, también con Google Analytics. Nunca ve tus datos financieros.">
        <div>
          <Button variant="tint" tone="neutral" onClick={() => window.dispatchEvent(new Event("rumbo:cookies"))}>
            Cambiar mi elección
          </Button>
        </div>
      </Section>
      <DeleteAccount onDeleted={onSignedOut} />
    </div>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-[var(--gridline)] pt-5">
      <div>
        <h3 className="font-semibold text-[var(--text-primary)]">{title}</h3>
        <p className="text-sm text-[var(--text-muted)]">{description}</p>
      </div>
      {children}
    </section>
  );
}

function Message({ error, ok }: { error: string | null; ok?: string | null }) {
  if (error)
    return (
      <p role="alert" className="text-sm text-[var(--status-critical)]">
        {error}
      </p>
    );
  return ok ? <p className="text-sm text-[var(--series-savings)]">{ok}</p> : null;
}

function Copies({ data }: { data: FinancialData }) {
  const confirm = useConfirm();
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  return (
    <Section
      title="Copia de tus datos"
      description="Descarga todo en un fichero para tenerlo tú, o restaura una copia. Ojo: la copia va sin cifrar, guárdala en un sitio seguro."
    >
      <div className="flex flex-wrap gap-2">
        <Button variant="tint" tone="neutral" disabled={!data.vault} onClick={() => data.vault && downloadCopy(data.vault)}>
          Descargar copia
        </Button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const chosen = e.target.files?.[0];
            e.target.value = "";
            if (!chosen) return;
            setError(null);
            setOk(null);
            if (!(await confirm("Restaurar la copia sustituye TODOS tus datos actuales por los de la copia. ¿Seguir?"))) return;
            try {
              await data.importCopy(await readCopy(chosen));
                track("import_copy");
              setOk("Copia restaurada.");
            } catch (err) {
              setError(err instanceof Error ? err.message : "No se ha podido restaurar la copia");
            }
          }}
        />
        <Button variant="tint" tone="neutral" onClick={() => file.current?.click()}>
          Restaurar una copia
        </Button>
      </div>
      <Message error={error} ok={ok} />
    </Section>
  );
}

function usePasswordForm(run: () => Promise<string | void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      setOk((await run()) ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Algo ha fallado");
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, ok, onSubmit };
}

function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const form = usePasswordForm(async () => {
    await changePassword(current, next);
    setCurrent("");
    setNext("");
    return "Contraseña cambiada. Las sesiones de otros dispositivos se han cerrado.";
  });
  return (
    <Section title="Cambiar la contraseña" description="Tus datos no se tocan: solo cambia la llave con la que se abren.">
      <form onSubmit={form.onSubmit} className="flex flex-col gap-3">
        <Field label="Contraseña actual">
          <input type="password" className={inputClass} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
        </Field>
        <Field label={`Contraseña nueva (mínimo ${MIN_PASSWORD_LENGTH} caracteres)`}>
          <input
            type="password"
            className={inputClass}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            required
          />
        </Field>
        <Message error={form.error} ok={form.ok} />
        <div>
          <Button type="submit" tone="ink" disabled={form.busy}>
            {form.busy ? "Cambiando…" : "Cambiar contraseña"}
          </Button>
        </div>
      </form>
    </Section>
  );
}

function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
  const confirm = useConfirm();
  const [password, setPassword] = useState("");
  const form = usePasswordForm(async () => {
    if (!(await confirm("Se borrarán tu cuenta y todos tus datos, sin vuelta atrás. ¿Seguro?"))) return;
    await deleteAccount(password);
    onDeleted();
  });
  return (
    <Section title="Borrar la cuenta" description="Borra tu cuenta y todos tus datos de nuestro servidor, para siempre. Descarga antes una copia si la quieres.">
      <form onSubmit={form.onSubmit} className="flex flex-col gap-3">
        <Field label="Tu contraseña, para confirmar">
          <input type="password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </Field>
        <Message error={form.error} />
        <div>
          <Button type="submit" tone="critical" disabled={form.busy}>
            {form.busy ? "Borrando…" : "Borrar mi cuenta"}
          </Button>
        </div>
      </form>
    </Section>
  );
}
