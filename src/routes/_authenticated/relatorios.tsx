import { createFileRoute } from "@tanstack/react-router";
import { EmptyState, PageHeader } from "@/components/app/ui-bits";
import { appHead } from "@/components/app/page-head";

export const Route = createFileRoute("/_authenticated/relatorios")({
  head: () => appHead("Relatórios", "Relatórios do LeadHunter."),
  component: () => (
    <>
      <PageHeader title="Relatórios" />
      <EmptyState title="Em construção" description="Esta página será concluída na próxima etapa." />
    </>
  ),
});
