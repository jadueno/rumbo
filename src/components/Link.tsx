import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { navigate } from "../router";

/** Un enlace interno que no recarga la página (Ctrl/Cmd+clic sigue abriendo pestaña nueva). */
export function Link({ to, onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }) {
  return (
    <a
      {...props}
      href={to}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        navigate(to);
      }}
    />
  );
}
