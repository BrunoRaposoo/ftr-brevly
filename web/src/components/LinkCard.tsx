import { useEffect, useRef, useState } from "react";
import { Check, Copy, Trash } from "@phosphor-icons/react";
import { IconButton } from "./ui/IconButton";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { useDeleteLink } from "../hooks/useDeleteLink";

export interface LinkCardProps {
  link: {
    id: string;
    originalUrl: string;
    shortUrl: string;
    accessCount: number;
  };
}

export function LinkCard({ link }: LinkCardProps) {
  const [copied, setCopied] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { mutate, isPending, isError, error, reset } = useDeleteLink();

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    await navigator.clipboard.writeText(link.shortUrl);
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1500);
  }

  function handleOpenConfirm() {
    reset();
    setConfirmOpen(true);
  }

  function handleDelete() {
    mutate(link.id, {
      onSuccess: () => setConfirmOpen(false),
    });
  }

  return (
    <div className="flex items-center justify-between gap-4 py-0.5 lg:gap-5">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="truncate text-sm font-semibold text-primary">{link.shortUrl}</p>
        <p className="truncate text-xs text-foreground-muted">{link.originalUrl}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-xs text-muted">
          {link.accessCount} {link.accessCount === 1 ? "acesso" : "acessos"}
        </span>
        <IconButton
          aria-label={copied ? "Copiado!" : "Copiar link"}
          onClick={handleCopy}
          className={copied ? "text-primary" : undefined}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </IconButton>
        <IconButton aria-label="Excluir link" onClick={handleOpenConfirm}>
          <Trash size={16} />
        </IconButton>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        title="Excluir link"
        message={`Deseja excluir ${link.shortUrl}?`}
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        isLoading={isPending}
        error={isError ? (error?.message ?? null) : null}
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
