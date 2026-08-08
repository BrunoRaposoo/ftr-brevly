import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";
import { useCreateLink } from "../hooks/useCreateLink";
import { newLinkSchema, type NewLinkFormValues, type NewLinkOutput } from "../lib/validation";

export function NewLinkForm() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<NewLinkFormValues>({
    resolver: zodResolver(newLinkSchema),
  });

  const mutation = useCreateLink();
  const onSubmit = handleSubmit(async (data: NewLinkOutput) => {
    mutation.mutate(data.originalUrl);
  });

  return (
    <div className="flex w-full max-w-[380px] flex-col gap-5 rounded-lg bg-surface p-6 lg:gap-6 lg:p-8">
      <h2 className="text-lg font-bold text-foreground">Novo link</h2>
      <form onSubmit={onSubmit} className="flex flex-col gap-5 lg:gap-6" noValidate>
        <Input
          label="LINK ORIGINAL"
          placeholder="www.exemplo.com.br"
          error={errors.originalUrl?.message}
          {...register("originalUrl")}
        />
        <Input
          label="LINK ENCURTADO"
          placeholder="brev.ly/"
          readOnly
          value={mutation.data?.shortUrl ?? ""}
        />
        {mutation.isError ? (
          <p className="text-xs text-error" role="alert">
            Falha ao criar link. Tente novamente.
          </p>
        ) : null}
        <Button type="submit" disabled={mutation.isPending} className="w-full">
          {mutation.isPending ? "Salvando..." : "Salvar link"}
        </Button>
      </form>
    </div>
  );
}
