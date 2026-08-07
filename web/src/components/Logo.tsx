import logoIcon from "../assets/logo.svg";

export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <img src={logoIcon} alt="Brev.ly" className="h-8 w-8" />
      <span className="font-logo text-2xl font-bold text-primary">brev.ly</span>
    </div>
  );
}
