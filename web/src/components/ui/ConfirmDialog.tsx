import { Warning } from "@phosphor-icons/react";
import { Button } from "./Button";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  isLoading?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  isLoading = false,
  error,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={isLoading ? () => {} : onCancel} ariaLabel={title}>
      <div className="flex flex-col items-center gap-4 text-center">
        <Warning size={32} className="text-error" aria-hidden="true" />
        <h2 className="text-lg font-bold text-foreground">{title}</h2>
        <p className="break-words text-sm text-foreground-muted">{message}</p>
        {error ? (
          <p role="alert" className="text-xs font-semibold text-error">
            {error}
          </p>
        ) : null}
        <div className="mt-2 flex w-full items-center gap-3">
          <Button
            variant="secondary"
            className="flex-1 h-12! rounded-lg! px-5! text-sm!"
            onClick={onCancel}
            disabled={isLoading}
          >
            {cancelLabel}
          </Button>
          <Button variant="danger" className="flex-1" onClick={onConfirm} disabled={isLoading}>
            {isLoading ? (
              <span
                aria-hidden="true"
                className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
              />
            ) : null}
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
