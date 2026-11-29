import type { VaultData } from "../../domain/vault";

/** Descarga la copia de los datos como JSON. Va SIN cifrar: es para tenerla tú. */
export function downloadCopy(vault: VaultData): void {
  const date = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(new Blob([JSON.stringify(vault, null, 2)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `rumbo-copia-${date}.json` });
  a.click();
  URL.revokeObjectURL(url);
}

/** Lee un fichero de copia elegido por la persona. */
export async function readCopy(file: File): Promise<unknown> {
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error("El fichero no es una copia de Rumbo (no es un JSON válido)");
  }
}
