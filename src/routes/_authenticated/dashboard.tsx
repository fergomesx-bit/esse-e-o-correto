import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarClock, FileUp, Plus, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { STAGES, formatDate } from "@/lib/leads";
import { fetchTopUncontactedLeads } from "@/lib/firestore-data";
import { statsQuery, upcomingTasksQuery } from "@/lib/queries";
import { EmptyState, PageHeader, ScoreBadge, SiteBadge } from "@/components/app/ui-bits";
import { ImportCsvDialog } from "@/components/app/import-csv-dialog";
import { LeadFormDialog } from "@/components/app/lead-form-dialog";
import { appHead } from "@/components/app/page-head";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => appHead("Dashboard", "Indicadores da sua prospecção."),
  component: Dashboard,
});

const tooltipStyle = {
  background: "var(--color-popover)",
  border: "1px solid var(--color-border)",
  borderRadius: 8,
  fontSize: 12,
};

function Stat({ label, value, hint, accent }: { label: string; value: number | undefined; hint?: string | undefined; accent?: boolean }) {
  return (
    <div className="surface p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`tabular mt-2 text-2xl font-semibold ${accent ? "text-primary" : ""}`}>{value ?? "–"}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Dashboard() {
  const { data: s } = useQuery(statsQuery());
  const { data: tasks } = useQuery(upcomingTasksQuery());
  const { data: top } = useQuery({
    queryKey: ["leads", "top"],
    queryFn: () => fetchTopUncontactedLeads(6),
  });
  const [importOpen, setImportOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const pct = (a?: number, b?: number) => (a && b ? `${Math.round((a / b) * 100)}% do total` : undefined);
  const stageData = STAGES.map((st) => ({ name: st.label, total: s?.by_stage?.[st.value] ?? 0 }));
  const weekly = (s?.weekly ?? []).map((w) => ({ ...w, label: w.week.slice(8, 10) + "/" + w.week.slice(5, 7) }));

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
      <PageHeader title="Dashboard" description="Números reais da sua base, atualizados a cada alteração." actions={actions} />

      {s && s.total === 0 ? (
        <EmptyState
          icon={<FileUp className="size-5" />}
          title="Sua base está vazia"
          description="Importe uma planilha de empresas ou cadastre a primeira manualmente. Os indicadores aparecem assim que houver dados."
          action={<div className="flex gap-2">{actions}</div>}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
            <Stat label="Empresas encontradas" value={s?.total} />
            <Stat label="Sem site identificado" value={s?.sem_site} hint={pct(s?.sem_site, s?.total)} accent />
            <Stat label="Com site" value={s?.com_site} />
            <Stat label="Site desatualizado/fora" value={s?.desatualizado} />
            <Stat label="Com WhatsApp" value={s?.com_whatsapp} />
            <Stat label="Com telefone" value={s?.com_telefone} />
            <Stat label="Ainda não contatados" value={s?.nao_contatados} />
            <Stat label="Contatos realizados" value={s?.contatados} />
            <Stat label="Respostas recebidas" value={s?.responderam} />
            <Stat label="Reuniões agendadas" value={s?.reunioes} />
            <Stat label="Clientes convertidos" value={s?.convertidos} accent />
            <Stat label="Oportunidades altas" value={s?.oportunidade_alta} />
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <div className="surface p-5 lg:col-span-3">
              <div className="mb-4 flex items-center justify-between">
                <p className="font-medium">Evolução semanal</p>
                <p className="text-xs text-muted-foreground">últimas 8 semanas</p>
              </div>
              <div className="h-64">
                <ResponsiveContainer>
                  <AreaChart data={weekly} margin={{ left: -20, right: 8 }}>
                    <CartesianGrid stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="var(--color-muted-foreground)" />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={11} stroke="var(--color-muted-foreground)" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Area type="monotone" dataKey="novos" name="Novos leads" stroke="var(--color-chart-1)" fill="var(--color-chart-1)" fillOpacity={0.12} strokeWidth={2} />
                    <Area type="monotone" dataKey="contatos" name="Contatos" stroke="var(--color-chart-2)" fill="var(--color-chart-2)" fillOpacity={0.12} strokeWidth={2} />
                    <Area type="monotone" dataKey="convertidos" name="Convertidos" stroke="var(--color-chart-3)" fill="var(--color-chart-3)" fillOpacity={0.1} strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="surface p-5 lg:col-span-2">
              <p className="mb-4 font-medium">Funil comercial</p>
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart data={stageData} layout="vertical" margin={{ left: 0, right: 12 }}>
                    <XAxis type="number" hide allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={130} tickLine={false} axisLine={false} fontSize={11} stroke="var(--color-muted-foreground)" />
                    <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--color-muted)" }} />
                    <Bar dataKey="total" name="Leads" fill="var(--color-chart-1)" radius={[0, 4, 4, 0]} barSize={12} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="surface p-5">
              <div className="mb-3 flex items-center gap-2">
                <TrendingUp className="size-4 text-primary" />
                <p className="font-medium">Melhores oportunidades ainda não contatadas</p>
              </div>
              {top?.length ? (
                <ul className="divide-y">
                  {top.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <Link to="/leads/$id" params={{ id: l.id }} className="truncate font-medium hover:text-primary">
                          {l.name}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {[l.segment, l.city].filter(Boolean).join(" · ") || "—"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <SiteBadge status={l.site_status} />
                        <ScoreBadge score={l.score} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhum lead aguardando primeiro contato.</p>
              )}
            </div>
            <div className="surface p-5">
              <div className="mb-3 flex items-center gap-2">
                <CalendarClock className="size-4 text-primary" />
                <p className="font-medium">Próximas tarefas</p>
              </div>
              {tasks?.length ? (
                <ul className="divide-y">
                  {tasks.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm">{t.title}</p>
                        <Link to="/leads/$id" params={{ id: t.lead_id }} className="truncate text-xs text-muted-foreground hover:text-primary">
                          {(t.leads as { name: string } | null)?.name}
                        </Link>
                      </div>
                      <span className="tabular shrink-0 text-xs text-muted-foreground">{t.due_date ? formatDate(t.due_date + "T12:00:00") : "sem data"}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhuma tarefa pendente. Crie tarefas na ficha de cada empresa.</p>
              )}
            </div>
          </div>
        </div>
      )}
      <ImportCsvDialog open={importOpen} onOpenChange={setImportOpen} />
      <LeadFormDialog open={formOpen} onOpenChange={setFormOpen} />
    </>
  );
}
