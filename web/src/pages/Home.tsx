import { Logo } from "../components/Logo";
import { NewLinkForm } from "../components/NewLinkForm";
import { LinksList } from "../components/LinksList";

export function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center gap-12 bg-white px-6 py-12">
      <Logo />
      <div className="flex w-full max-w-5xl flex-col items-center gap-12 lg:flex-row lg:items-start lg:justify-center">
        <NewLinkForm />
        <LinksList />
      </div>
    </main>
  );
}
