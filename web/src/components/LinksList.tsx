import { Button } from "./ui/Button";
import { Spinner } from "./ui/Spinner";
import { EmptyState } from "./EmptyState";
import { LinkCard } from "./LinkCard";
import { useLinks } from "../hooks/useLinks";
import { cn } from "../lib/cn";

interface LinksListProps {
  className?: string;
}

export function LinksList({ className }: LinksListProps) {
  const { data, isPending, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useLinks();

  const items = data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <section className={cn("flex w-full max-w-[640px] flex-col gap-6", className)}>
      <h2 className="text-sm font-semibold text-foreground">Meus links</h2>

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
        <ul className="flex flex-col divide-y divide-border-soft">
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
