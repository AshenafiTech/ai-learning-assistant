import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "../../lib/cn";
import Button from "./Button";

const SIZES = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };

/**
 * Modal dialog built on the native <dialog> element: focus is trapped, the page behind is
 * inert, and Escape closes it (unless `dismissible` is false, e.g. while saving).
 */
const Dialog = ({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  dismissible = true,
  className,
}) => {
  const ref = useRef(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        // Native <dialog> focuses the first focusable element (the close button);
        // prefer an element marked data-autofocus (e.g. the first field, or Cancel)
        dialog.querySelector("[data-autofocus]")?.focus();
      }
      document.documentElement.style.overflow = "hidden"; // lock page scroll behind the dialog
    } else {
      if (dialog.open) dialog.close();
      document.documentElement.style.overflow = "";
    }
  }, [open]);

  useEffect(() => () => {
    document.documentElement.style.overflow = "";
  }, []);

  const requestClose = () => {
    if (dismissible) onClose?.();
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => {
        // Click on the backdrop (outside the panel) closes the dialog
        if (e.target === ref.current) requestClose();
      }}
      className={cn(
        "m-auto w-[calc(100%-2rem)] rounded-2xl border border-border bg-surface p-0 text-fg shadow-lg",
        "backdrop:bg-black/50 backdrop:backdrop-blur-[2px]",
        "open:animate-in open:fade-in-0 open:zoom-in-95 open:duration-150",
        SIZES[size],
        className
      )}
    >
      {open && (
        <div className="flex max-h-[85vh] flex-col">
          {(title || dismissible) && (
            <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-3">
              <div className="min-w-0">
                {title && (
                  <h2 id={titleId} className="text-lg font-semibold text-fg">
                    {title}
                  </h2>
                )}
                {description && (
                  <p id={descriptionId} className="mt-1 text-sm text-muted">
                    {description}
                  </p>
                )}
              </div>
              {dismissible && (
                <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={requestClose} className="-mr-2">
                  <X className="size-4" aria-hidden="true" />
                </Button>
              )}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 custom-scrollbar">{children}</div>
          {footer && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-surface-2/60 px-6 py-4 rounded-b-2xl">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
};

export default Dialog;
