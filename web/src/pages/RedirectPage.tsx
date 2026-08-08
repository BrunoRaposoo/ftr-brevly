import { useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import { Logo } from "../components/Logo";
import { Spinner } from "../components/ui/Spinner";
import { NotFoundPage } from "./NotFoundPage";
import { useResolveLink } from "../hooks/useResolveLink";
import { useIncrementAccess } from "../hooks/useIncrementAccess";

export function RedirectPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const { data, isPending, isError } = useResolveLink(slug);
  const increment = useIncrementAccess();
  const redirectedRef = useRef(false);

  useEffect(() => {
    if (!data || redirectedRef.current) return;
    redirectedRef.current = true;
    const originalUrl = data.originalUrl;
    increment.mutateAsync(data.id).catch(() => {}).finally(() => {
      window.location.assign(originalUrl);
    });
  }, [data, increment]);

  if (isError || (!isPending && !data)) {
    return <NotFoundPage />;
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-border-soft px-3">
      <Logo />
      <Spinner />
    </main>
  );
}
