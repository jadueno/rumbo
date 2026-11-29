import { useEffect, useState } from "react";

/**
 * Enrutado mínimo por la URL, sin dependencias: las páginas públicas (inicio, calculadoras, privacidad) necesitan
 * su propia dirección para que se puedan enlazar y las encuentre Google. Dentro de la app las secciones siguen siendo
 * estado (no cambian la URL), como siempre.
 */

const listeners = new Set<() => void>();

export function navigate(path: string): void {
  if (path === window.location.pathname) return;
  window.history.pushState(null, "", path);
  window.scrollTo(0, 0);
  listeners.forEach((listener) => listener());
}

export function usePath(): string {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    listeners.add(update);
    window.addEventListener("popstate", update);
    return () => {
      listeners.delete(update);
      window.removeEventListener("popstate", update);
    };
  }, []);
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

/** Título y descripción de cada página pública (Google los usa en los resultados). */
export function usePageMeta(title: string, description: string): void {
  useEffect(() => {
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  }, [title, description]);
}
