import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FileUp, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LeadExplorer } from "@/components/app/lead-explorer";
import { ImportCsvDialog } from "@/components/app/import-csv-dialog";
import { LeadFormDialog } from "@/components/app/lead-form-dialog";
import { PageHeader } from "@/components/app/ui-bits";
import { appHead } from "@/components/app/page-head";

export const Route = createFileRoute("/_authenticated/leads/")({
  head: () => appHead("Leads encontrados", "Todas as empresas da sua base de prospecção."),
  component: Leads,
});

function Leads() {
  const [importOpen, setImportOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const actions = (
    <>
      <Button variant="outline" onClick={() => setFormOpen(true)}>
        <Plus /> Cadastrar
      </Button>
      <Button onClick={() => setImportOpen(true)}>
        <FileUp /> Importar planilha
      </Button>
    </>
  );
  return (
    <>
      <PageHeader title="Leads encontrados" description="Sua base completa. Clique no nome para abrir a ficha." actions={actions} />
      <LeadExplorer emptyAction={<div className="flex gap-2">{actions}</div>} />
      <ImportCsvDialog open={importOpen} onOpenChange={setImportOpen} />
      <LeadFormDialog open={formOpen} onOpenChange={setFormOpen} />
    </>
  );
}
