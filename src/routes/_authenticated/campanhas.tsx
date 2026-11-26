import { createFileRoute, Link } from "@tanstack/react-router";
import { Megaphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/app/ui-bits";
import { appHead } from "@/components/app/page-head";

export const Route = createFileRoute("/_authenticated/campanhas")({
  head: () => appHead("Campanhas", "Abordagens em grupo para listas de empresas."),
  component: Campanhas,
});

function Campanhas() {
  return (
    <>
      <PageHeader title="Campanhas" description="Abordagens em grupo para uma lista de empresas." />
      <EmptyState
        icon={<Megaphone className="size-5" />}
        title="Disponível na próxima etapa"
        description="Campanhas dependem da integração oficial do WhatsApp Business, que exige aprovação da Meta. Por enquanto, use filtros em Leads para montar sua lista e o Assistente de IA para escrever cada mensagem."
        action={
          <Button asChild variant="outline">
            <Link to="/leads/sem-site">Ver leads sem site</Link>
          </Button>
        }
      />
    </>
  );
}
