import { useEffect, useRef, useState } from "react";
import { Check, Copy, Trash } from "@phosphor-icons/react";
import { IconButton } from "./ui/IconButton";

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
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  return (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="truncate text-sm font-semibold text-foreground">{link.shortUrl}</p>
        <p className="truncate text-xs text-foreground-muted">{link.originalUrl}</p>
        <p className="text-xs text-muted">
          {link.accessCount} {link.accessCount === 1 ? "acesso" : "acessos"}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <IconButton
          aria-label={copied ? "Copiado!" : "Copiar link"}
          onClick={handleCopy}
          className={copied ? "text-primary" : undefined}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </IconButton>
        <IconButton aria-label="Excluir link" disabled>
          <Trash size={16} />
        </IconButton>
      </div>
    </div>
  );
}
