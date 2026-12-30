"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { useFormStatus } from "react-dom";

/**
 * A form's submit button. While the form is saving it shows that it's working
 * and ignores further clicks, so nothing is sent twice. It stays focusable,
 * and works as a plain button before the page's JavaScript has loaded.
 */
export function Submit({ children, onClick, disabled, ...rest }: Omit<ComponentProps<"button">, "type">) {
  const { pending } = useFormStatus();
  const [pressed, setPressed] = useState(false);
  useEffect(() => { if (!pending) setPressed(false); }, [pending]);
  return (
    <button {...rest} type="submit" disabled={disabled} data-busy={pending && pressed ? "" : undefined} aria-disabled={pending || undefined}
      onClick={(e) => { if (pending) { e.preventDefault(); return; } setPressed(true); onClick?.(e); }}>
      {children}
    </button>
  );
}
