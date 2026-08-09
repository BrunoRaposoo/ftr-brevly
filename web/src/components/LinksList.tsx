import { DownloadSimple } from "@phosphor-icons/react";
import { Button } from "./ui/Button";
import { Spinner } from "./ui/Spinner";
import { EmptyState } from "./EmptyState";
import { LinkCard } from "./LinkCard";
import { useLinks } from "../hooks/useLinks";
import { useExportCsv } from "../hooks/useExportCsv";
import { cn } from "../lib/cn";

interface LinksListProps {
  className?: string;
}

export function LinksList({ className }: LinksListProps) {
  const { data, isPending, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useLinks();
  const { mutate, isPending: isExporting, isError: isExportError } = useExportCsv();

  const items = data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <section className={cn("flex w-full max-w-[580px] flex-col gap-4 rounded-lg bg-surface p-6 lg:gap-5 lg:p-8", className)}>
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-foreground">Meus links</h2>
        <Button variant="secondary" onClick={() => mutate()} disabled={isExporting}>
          {isExporting ? (
            <Spinner className="h-4 w-4" />
          ) : (
            <DownloadSimple size={16} aria-hidden="true" />
          )}
          Exportar CSV
        </Button>
      </header>

      {isExportError ? (
        <p role="alert" className="text-xs text-error">
          Falha ao exportar CSV. Tente novamente.
        </p>
      ) : null}

      {isPending ? (
        <Spinner className="self-center" />
      ) : isError ? (
        <div className="flex flex-col items-center gap-4" role="alert">
          <p className="text-xs text-error">Falha ao carregar links.</p>
          <Button variant="secondary" onClick={() => refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState />
      ) : (
        <ul className="flex flex-col gap-4 divide-y divide-border-soft">
          {items.map((link) => (
            <li key={link.id}>
              <LinkCard link={link} />
            </li>
          ))}
        </ul>
      )}

      {!isPending && !isError && hasNextPage ? (
        <Button
          variant="secondary"
          className="self-center"
          disabled={isFetchingNextPage}
          onClick={() => fetchNextPage()}
        >
          {isFetchingNextPage ? "Carregando..." : "Carregar mais"}
        </Button>
      ) : null}
    </section>
  );
}
