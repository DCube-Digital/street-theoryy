import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  busy = false,
  secondaryActionLabel = '',
  onSecondaryAction = null,
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null);
  const cancelBtnRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    if (open && !dialog.open) {
      dialog.showModal();
      requestAnimationFrame(() => cancelBtnRef.current?.focus());
    } else if (!open && dialog.open) {
      dialog.close();
    }

    return undefined;
  }, [open]);

  const handleClose = () => {
    if (dialogRef.current) {
      dialogRef.current.returnValue = '';
    }
    if (!busy) {
      onCancel?.();
    }
  };

  const handleCancelEvent = (event) => {
    if (busy) {
      event.preventDefault();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby={busy ? 'none' : 'closerequest'}
      aria-labelledby={titleId}
      onClose={handleClose}
      onCancel={handleCancelEvent}
      className="border border-[#D4AF37]/40 bg-[#111115] text-white shadow-2xl max-w-md"
    >
      <div className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-[#272730] pb-4">
          <h1
            id={titleId}
            className="text-sm font-semibold tracking-[0.16em] uppercase text-white"
          >
            {title}
          </h1>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Close dialog"
            className="inline-flex h-8 w-8 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-white disabled:opacity-40 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm text-neutral-300 leading-relaxed">{message}</p>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            ref={cancelBtnRef}
            type="button"
            autoFocus
            disabled={busy}
            onClick={onCancel}
            className="min-h-10 border border-[#383846] bg-[#18181F] px-4 text-xs font-medium tracking-[0.14em] uppercase text-white hover:border-white disabled:opacity-40 transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>

          {secondaryActionLabel && onSecondaryAction ? (
            <button
              type="button"
              disabled={busy}
              onClick={onSecondaryAction}
              className="min-h-10 border border-[#383846] bg-[#18181F] px-4 text-xs font-medium tracking-[0.14em] uppercase text-white hover:border-[#D4AF37] hover:text-[#D4AF37] disabled:opacity-40 transition-colors cursor-pointer"
            >
              {secondaryActionLabel}
            </button>
          ) : null}

          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="min-h-10 bg-red-600 px-5 text-xs font-semibold tracking-[0.14em] uppercase text-white hover:bg-red-500 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
