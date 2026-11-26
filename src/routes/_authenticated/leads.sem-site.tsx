import { createFileRoute } from "@tanstack/react-router";
import { LeadExplorer } from "@/components/app/lead-explorer";
import { PageHeader } from "@/components/app/ui-bits";
import { appHead } from "@/components/app/page-head";
import type { LeadFilters } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/leads/sem-site")({
  head: () => appHead("Leads sem site", "Empresas sem site identificado ou confirmado."),
  component: SemSite,
});

const PRESET: Partial<LeadFilters> = { site: ["sem_site_identificado", "sem_site_confirmado"] };

function SemSite() {
  return (
    <>
      <PageHeader
        title="Leads sem site"
        description="Empresas sem site identificado ou confirmado, ordenadas pela maior oportunidade. Perfis de Instagram, Facebook e Google não contam como site."
      />
      <LeadExplorer preset={PRESET} />
    </>
  );
}
