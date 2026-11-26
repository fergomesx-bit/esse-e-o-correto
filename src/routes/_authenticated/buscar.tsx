import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { FileUp, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LeadExplorer } from "@/components/app/lead-explorer";
import { ImportCsvDialog } from "@/components/app/import-csv-dialog";
import { LeadFormDialog } from "@/components/app/lead-form-dialog";
import { Notice, PageHeader } from "@/components/app/ui-bits";
import { appHead } from "@/components/app/page-head";

export const Route = createFileRoute("/_authenticated/buscar")({
  head: () => appHead("Buscar empresas", "Pesquise empresas por localização, segmento, presença digital e contato."),
  component: Buscar,
});

function Buscar() {
  const [importOpen, setImportOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const actions = (
    <>
      <Button variant="outline" onClick={() => setFormOpen(true)}>
        <Plus /> Cadastrar empresa
      </Button>
      <Button onClick={() => setImportOpen(true)}>
        <FileUp /> Importar planilha
      </Button>
    </>
  );
  return (
    <>
      <PageHeader
        title="Buscar empresas"
        description="Combine filtros de localização, segmento, presença digital e contato na sua base."
        actions={actions}
      />
      <div className="mb-4">
        <Notice>
          A busca é feita nas empresas que você importou ou cadastrou. A busca automática em fontes externas (como o
          Google) ainda não está ligada: ela depende de uma chave de acesso paga e será adicionada numa próxima etapa.
        </Notice>
      </div>
      <LeadExplorer defaultOpenFilters emptyAction={<div className="flex gap-2">{actions}</div>} />
      <ImportCsvDialog open={importOpen} onOpenChange={setImportOpen} />
      <LeadFormDialog open={formOpen} onOpenChange={setFormOpen} />
    </>
  );
}
