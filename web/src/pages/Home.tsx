import { Logo } from "../components/Logo";
import { NewLinkForm } from "../components/NewLinkForm";

export function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center gap-12 bg-white px-6 py-12">
      <Logo />
      <NewLinkForm />
    </main>
  );
}
