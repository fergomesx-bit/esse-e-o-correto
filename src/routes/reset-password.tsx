import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Acesso à conta — LeadHunter" },
      { name: "description", content: "Acesse sua conta do LeadHunter com o Google." },
      { property: "og:title", content: "Acesso à conta — LeadHunter" },
      { property: "og:description", content: "Acesse sua conta do LeadHunter com o Google." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="surface w-full max-w-sm space-y-4 p-6 text-center">
        <h1 className="text-lg font-semibold">Acesso via Google</h1>
        <p className="text-sm text-muted-foreground">
          O acesso ao LeadHunter é feito diretamente com sua conta Google, sem necessidade de senha separada.
        </p>
        <Button asChild className="w-full">
          <Link to="/auth">Ir para login</Link>
        </Button>
      </div>
    </div>
  );
}
