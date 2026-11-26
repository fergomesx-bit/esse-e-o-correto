import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { MessageCircle, Search } from "lucide-react";
import { toast } from "sonner";
import { fetchCrmLeads, updateLead } from "@/lib/firestore-data";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { STAGES, type Lead, type LeadStage } from "@/lib/leads";
import { useInvalidateLeads } from "@/lib/queries";
import { PageHeader, Pill, ScoreBadge, SiteBadge } from "@/components/app/ui-bits";
import { appHead } from "@/components/app/page-head";

export const Route = createFileRoute("/_authenticated/crm")({
  head: () => appHead("CRM comercial", "Funil de prospecção com as etapas de cada empresa."),
  component: Crm,
});

type CrmLead = Pick<Lead, "id" | "name" | "segment" | "city" | "state" | "stage" | "score" | "site_status" | "whatsapp" | "do_not_contact">;

function Crm() {
  const qc = useQueryClient();
  const invalidate = useInvalidateLeads();
  const [q, setQ] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<LeadStage | null>(null);
  const { data } = useQuery({
    queryKey: ["crm"],
    queryFn: () => fetchCrmLeads(),
  });

  const grouped = useMemo(() => {
    const term = q.trim().toLowerCase();
    const map = Object.fromEntries(STAGES.map((s) => [s.value, [] as CrmLead[]])) as Record<LeadStage, CrmLead[]>;
    for (const l of data ?? []) if (!term || l.name.toLowerCase().includes(term)) map[l.stage].push(l);
    return map;
  }, [data, q]);

  async function move(id: string, stage: LeadStage) {
    const prev = qc.getQueryData<CrmLead[]>(["crm"]);
    if (prev?.find((l) => l.id === id)?.stage === stage) return;
    qc.setQueryData<CrmLead[]>(["crm"], (old) => old?.map((l) => (l.id === id ? { ...l, stage } : l)));
    try {
      await updateLead(id, { stage });
      invalidate();
    } catch (err) {
      qc.setQueryData(["crm"], prev);
      toast.error((err as Error).message);
    }
  }

  return (
    <>
      <PageHeader
        title="CRM comercial"
        description="Arraste os cartões entre as etapas, ou use o seletor de cada cartão no celular."
        actions={
          <div className="relative w-64">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="bg-card pl-9" placeholder="Filtrar por nome" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        }
      />
      <div className="-mx-4 overflow-x-auto px-4 pb-4 md:-mx-8 md:px-8">
        <div className="flex gap-3">
          {STAGES.map((s) => (
            <section
              key={s.value}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(s.value);
              }}
              onDragLeave={() => setOver((o) => (o === s.value ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                if (dragId) move(dragId, s.value);
                setDragId(null);
              }}
              className={cn(
                "flex w-72 shrink-0 flex-col rounded-xl border bg-muted/60 transition-colors",
                over === s.value && "border-primary bg-primary-soft",
              )}
            >
              <header className="flex items-center justify-between px-3 py-2.5">
                <h2 className="text-sm font-medium">{s.label}</h2>
                <span className="tabular text-xs text-muted-foreground">{grouped[s.value].length}</span>
              </header>
              <div className="flex max-h-[calc(100vh-15rem)] min-h-24 flex-col gap-2 overflow-y-auto px-2 pb-2">
                {grouped[s.value].map((l) => (
                  <article
                    key={l.id}
                    draggable
                    onDragStart={() => setDragId(l.id)}
                    onDragEnd={() => setDragId(null)}
                    className={cn("surface cursor-grab p-3 active:cursor-grabbing", dragId === l.id && "opacity-50")}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link to="/leads/$id" params={{ id: l.id }} className="text-sm leading-snug font-medium hover:text-primary">
                        {l.name}
                      </Link>
                      <ScoreBadge score={l.score} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {[l.segment, l.city].filter(Boolean).join(" · ") || "—"}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      <SiteBadge status={l.site_status} />
                      {l.whatsapp && <MessageCircle aria-label="Tem WhatsApp" className="size-3.5 text-primary" />}
                      {l.do_not_contact && <Pill tone="danger">Não abordar</Pill>}
                    </div>
                    <Select value={l.stage} onValueChange={(v) => move(l.id, v as LeadStage)}>
                      <SelectTrigger className="mt-2 h-7 text-xs md:hidden">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STAGES.map((st) => (
                          <SelectItem key={st.value} value={st.value}>
                            {st.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
