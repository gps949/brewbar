import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils.ts";
import { Button } from "./button.tsx";

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

interface BaseProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  panelClassName,
}: BaseProps & { footer?: ReactNode; panelClassName?: string }) {
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "animate-in relative z-10 flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border bg-card shadow-xl",
          panelClassName,
        )}
      >
        {title && (
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="min-w-0 truncate font-semibold">{title}</h2>
            <Button variant="ghost" size="icon" className="shrink-0" onClick={onClose} aria-label="close">
              <X />
            </Button>
          </div>
        )}
        <div className="overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-4 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({ open, onClose, title, children, className }: BaseProps & { className?: string }) {
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        className={cn(
          "absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l bg-card shadow-2xl",
          className,
        )}
        style={{ animation: "fade-in 0.18s ease-out" }}
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="min-w-0 truncate font-semibold">{title}</h2>
          <Button variant="ghost" size="icon" className="shrink-0" onClick={onClose} aria-label="close">
            <X />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}
