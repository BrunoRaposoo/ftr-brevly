import { useNavigate } from "react-router-dom";
import notFoundSvg from "../assets/not-found.svg";
import { Logo } from "../components/Logo";
import { Button } from "../components/ui/Button";

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <main className="flex min-h-screen flex-col items-center bg-border-soft px-3 pt-8 pb-12 lg:px-6 lg:pt-[88px]">
      <Logo />
      <div className="flex w-full max-w-[380px] flex-col items-center gap-6 pt-8 text-center">
        <img src={notFoundSvg} alt="Ilustração 404" className="w-full" />
        <h1 className="text-lg font-bold text-foreground">Página não encontrada</h1>
        <Button onClick={() => navigate("/")}>Voltar ao início</Button>
      </div>
    </main>
  );
}
