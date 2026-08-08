import { Link } from "@phosphor-icons/react";

export function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <Link size={40} className="text-border" aria-hidden="true" />
      <p className="text-xs font-semibold uppercase tracking-wide text-foreground-muted">
        Ainda não existem links cadastrados
      </p>
    </div>
  );
}
