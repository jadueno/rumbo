import { useRef, useState } from "react";
import { BrandMark } from "../../components/BrandMark";
import { Button } from "../../components/Button";
import { ProfileScreen } from "../perfil/ProfileScreen";
import type { FinancialData } from "../../data/useFinancialData";
import { track } from "../../data/analytics";
import { readCopy } from "./copyFile";

/**
 * Lo primero al estrenar la cuenta: el nombre, la edad (para comparar el patrimonio con el de tu edad) y cuántos meses
 * quieres de colchón. O, si vienes de otra instalación de Rumbo, importar la copia y listo.
 */
export function OnboardingScreen({ data }: { data: FinancialData }) {
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="app-shell flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface-1)] p-8 shadow-float">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <BrandMark size="md" />
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">Empecemos por ti</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Con tu edad, Rumbo compara tu patrimonio con lo recomendable; con los meses de colchón, mide tu fondo de emergencia. Luego
            añadirás tus cuentas, ingresos y gastos.
          </p>
        </div>
        <ProfileScreen profile={data.rawProfile ?? { name: "", birthDate: "", emergencyFundTargetMonths: 6 }} onUpdateProfile={data.updateProfile} />
        <div className="mt-6 border-t border-[var(--gridline)] pt-4 text-center text-sm text-[var(--text-secondary)]">
          <p className="mb-2">¿Tienes una copia de Rumbo?</p>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const chosen = e.target.files?.[0];
              if (!chosen) return;
              setError(null);
              try {
                await data.importCopy(await readCopy(chosen));
                track("import_copy");
              } catch (err) {
                setError(err instanceof Error ? err.message : "No se ha podido importar la copia");
              }
            }}
          />
          <Button variant="tint" tone="neutral" onClick={() => file.current?.click()}>
            Importar una copia
          </Button>
          {error && (
            <p role="alert" className="mt-2 text-sm text-[var(--status-critical)]">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
