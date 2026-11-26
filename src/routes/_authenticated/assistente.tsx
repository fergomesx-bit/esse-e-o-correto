import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { fetchAssistantLeads } from "@/lib/firestore-data";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Lead } from "@/lib/leads";
import { settingsQuery } from "@/lib/queries";
import { AiPanel } from "@/components/app/ai-panel";
import { EmptyState, Notice, PageHeader, ScoreBadge, SiteBadge } from "@/components/app/ui-bits";
import { appHead } from "@/components/app/page-head";

export const Route = createFileRoute("/_authenticated/assistente")({
  head: () => appHead("Assistente de IA", "Análises e mensagens personalizadas com os dados reais de cada empresa."),
  component: Assistente,
});

function Assistente() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [selected, setSelected] = useState<Lead | null>(null);
  const { data: settings } = useQuery(settingsQuery());
  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data: leads } = useQuery({
    queryKey: ["leads", "assistant", term],
    queryFn: () => fetchAssistantLeads(term),
  });

  return (
    <>
      <PageHeader title="Assistente de IA" description="Escolha uma empresa e o que você precisa. O texto usa somente os dados cadastrados." />
      {!settings?.sender_name && (
        <div className="mb-4">
          <Notice tone="signal">
            Para as mensagens saírem assinadas e com a sua oferta, preencha seu nome e o que você vende em{" "}
            <Link to="/configuracoes" className="font-medium text-primary underline">
              Configurações
            </Link>
            .
          </Notice>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <aside className="surface flex max-h-[70vh] flex-col overflow-hidden">
          <div className="border-b p-3">
            <div className="relative">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Buscar empresa" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          <ul className="flex-1 divide-y overflow-y-auto">
            {leads?.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  onClick={() => setSelected(l)}
                  className={cn("w-full px-3 py-2.5 text-left transition-colors hover:bg-muted", selected?.id === l.id && "bg-primary-soft")}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{l.name}</span>
                    <ScoreBadge score={l.score} />
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{[l.segment, l.city].filter(Boolean).join(" · ") || "—"}</p>
                </button>
              </li>
            ))}
            {leads && !leads.length && <li className="p-4 text-sm text-muted-foreground">Nenhuma empresa encontrada.</li>}
          </ul>
        </aside>
        <section>
          {selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Link to="/leads/$id" params={{ id: selected.id }} className="text-lg font-semibold hover:text-primary">
                  {selected.name}
                </Link>
                <SiteBadge status={selected.site_status} />
              </div>
              <AiPanel key={selected.id} lead={selected} />
            </div>
          ) : (
            <EmptyState title="Escolha uma empresa ao lado" description="Depois selecione o tipo de texto e clique em Gerar." />
          )}
        </section>
      </div>
    </>
  );
}
