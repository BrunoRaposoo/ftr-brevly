import logoIcon from "../assets/logo.svg";

export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <img src={logoIcon} alt="Brev.ly" className="h-6 w-6" />
      <span className="font-logo text-[19px] font-bold leading-none text-primary">brev.ly</span>
    </div>
  );
}
