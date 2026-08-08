import { Logo } from "../components/Logo";
import { NewLinkForm } from "../components/NewLinkForm";
import { LinksList } from "../components/LinksList";

export function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center bg-border-soft px-3 pt-8 pb-12 lg:px-6 lg:pt-[88px]">
      <div className="flex w-full max-w-[980px] flex-col items-center gap-6 lg:items-start lg:gap-8">
        <Logo />
        <div className="flex w-full flex-col items-center gap-3 lg:flex-row lg:items-start lg:gap-5">
          <NewLinkForm />
          <LinksList />
        </div>
      </div>
    </main>
  );
}
