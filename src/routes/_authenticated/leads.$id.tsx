import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ExternalLink,
  Facebook,
  Globe,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Radar,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { auth } from "@/lib/firebase";
import { createActivity, createTask, deleteLeads, deleteTask, toggleTask, updateLead } from "@/lib/firestore-data";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ACTIVITY_KINDS,
  ACTIVITY_LABEL,
  SITE_STATUS,
  STAGES,
  STAGE_LABEL,
  externalLink,
  formatDate,
  instagramLink,
  whatsappLink,
  type LeadStage,
} from "@/lib/leads";
import { activitiesQuery, leadQuery, tasksQuery, useInvalidateLeads, useUpdateLead } from "@/lib/queries";
import { explainScore, LEVEL_LABEL } from "@/lib/score";
import { checkLeadWebsite } from "@/lib/site-check.functions";
import { EmptyState, Notice, Pill, ScoreBadge, SiteBadge, StageBadge } from "@/components/app/ui-bits";
import { LeadFormDialog } from "@/components/app/lead-form-dialog";
import { AiPanel } from "@/components/app/ai-panel";
import { appHead } from "@/components/app/page-head";

export const Route = createFileRoute("/_authenticated/leads/$id")({
  head: () => appHead("Ficha da empresa", "Dados, histórico, tarefas e assistente de uma empresa."),
  component: LeadPage,
});

function stageChangeText(content: string) {
  const [from, to] = content.split("→") as [LeadStage, LeadStage];
  return `${STAGE_LABEL[from] ?? from} → ${STAGE_LABEL[to] ?? to}`;
}

function LeadPage() {
  const { id } = Route.useParams();
  const { data: lead, isLoading } = useQuery(leadQuery(id));
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [checking, setChecking] = useState(false);
  const update = useUpdateLead();
  const invalidate = useInvalidateLeads();
  const checkSite = useServerFn(checkLeadWebsite);
  const navigate = useNavigate();

  if (isLoading) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;
  if (!lead)
    return (
      <EmptyState
        title="Empresa não encontrada"
        description="Ela pode ter sido excluída."
        action={
          <Button asChild variant="outline">
            <Link to="/leads">Voltar aos leads</Link>
          </Button>
        }
      />
    );

  const score = explainScore(lead);

  async function verify() {
    if (!lead) return;
    setChecking(true);
    try {
      const idToken = (await auth.currentUser?.getIdToken()) ?? "";
      const r = await checkSite({
        data: {
          leadId: id,
          idToken,
          lead: {
            website: lead.website,
            instagram: lead.instagram,
            facebook: lead.facebook,
            has_google_business: lead.has_google_business,
            site_status: lead.site_status,
          },
        },
      });
      await updateLead(id, { site_status: r.status, site_check_notes: r.notes, site_checked_at: r.checkedAt });
      toast.success(SITE_STATUS.find((s) => s.value === r.status)?.label ?? "Verificado");
      invalidate();
    } catch (e) {
      toast.error((e as Error).message);
    }
    setChecking(false);
  }

  async function remove() {
    try {
      await deleteLeads([id]);
      toast.success("Empresa excluída.");
      invalidate();
      navigate({ to: "/leads" });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const channels = [
    { icon: MessageCircle, label: "WhatsApp", value: lead.whatsapp, href: whatsappLink(lead.whatsapp) },
    { icon: Phone, label: "Telefone", value: lead.phone, href: lead.phone ? `tel:${lead.phone}` : null },
    { icon: Mail, label: "E-mail", value: lead.email, href: lead.email ? `mailto:${lead.email}` : null },
    { icon: Instagram, label: "Instagram", value: lead.instagram, href: instagramLink(lead.instagram) },
    { icon: Facebook, label: "Facebook", value: lead.facebook, href: externalLink(lead.facebook) },
    { icon: Globe, label: "Site", value: lead.website, href: externalLink(lead.website) },
  ];

  return (
    <>
      <Link to="/leads" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Leads
      </Link>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{lead.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[lead.segment, [lead.city, lead.state].filter(Boolean).join("/")].filter(Boolean).join(" · ") || "Sem segmento"}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <SiteBadge status={lead.site_status} />
            <StageBadge stage={lead.stage} />
            <Pill tone={score.level === "alta" ? "success" : score.level === "media" ? "signal" : "muted"}>
              {LEVEL_LABEL[score.level]} · <span className="tabular">{score.score}</span>
            </Pill>
            {lead.do_not_contact && <Pill tone="danger">Não abordar</Pill>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={lead.stage} onValueChange={(v) => update.mutate({ id, patch: { stage: v as LeadStage } })}>
            <SelectTrigger className="w-48 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STAGES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={verify} disabled={checking}>
            <Radar /> {checking ? "Verificando…" : "Verificar site"}
          </Button>
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil /> Editar
          </Button>
          <Button variant="ghost" size="icon" aria-label="Excluir empresa" onClick={() => setConfirmDelete(true)}>
            <Trash2 />
          </Button>
        </div>
      </div>

      <Tabs defaultValue="geral">
        <TabsList>
          <TabsTrigger value="geral">Visão geral</TabsTrigger>
          <TabsTrigger value="historico">Histórico</TabsTrigger>
          <TabsTrigger value="tarefas">Tarefas</TabsTrigger>
          <TabsTrigger value="ia">Assistente de IA</TabsTrigger>
        </TabsList>

        <TabsContent value="geral" className="mt-4 grid gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="surface p-5">
              <p className="eyebrow mb-3">Canais públicos</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {channels.map((c) => (
                  <div key={c.label} className="flex items-center gap-3">
                    <c.icon className={`size-4 shrink-0 ${c.value ? "text-primary" : "text-border"}`} />
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">{c.label}</p>
                      {c.value && c.href ? (
                        <a href={c.href} target="_blank" rel="noreferrer" className="flex items-center gap-1 truncate text-sm hover:text-primary">
                          {c.value} <ExternalLink className="size-3 shrink-0" />
                        </a>
                      ) : (
                        <p className="text-sm text-muted-foreground">Não informado</p>
                      )}
                    </div>
                  </div>
                ))}
                <div className="flex items-center gap-3 sm:col-span-2">
                  <MapPin className={`size-4 shrink-0 ${lead.address ? "text-primary" : "text-border"}`} />
                  <div>
                    <p className="text-xs text-muted-foreground">Endereço</p>
                    <p className="text-sm">
                      {[lead.address, lead.neighborhood, lead.city, lead.state, lead.postal_code, lead.country].filter(Boolean).join(", ") || "Não informado"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="surface p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="eyebrow">Presença digital</p>
                <SiteBadge status={lead.site_status} />
              </div>
              <p className="text-sm">{lead.site_check_notes ?? SITE_STATUS.find((s) => s.value === lead.site_status)?.description}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Última verificação: {formatDate(lead.site_checked_at, true)}
                {lead.has_google_business && " · Tem perfil no Google Business"}
                {lead.reviews_count ? ` · ${lead.reviews_count} avaliações` : ""}
              </p>
              {lead.site_status === "sem_site_identificado" && (
                <div className="mt-4">
                  <Notice tone="signal">
                    <p>Você conferiu manualmente (Google, redes sociais) e não achou site próprio?</p>
                    <Button
                      size="sm"
                      className="mt-2"
                      onClick={() =>
                        update.mutate({
                          id,
                          patch: {
                            site_status: "sem_site_confirmado",
                            site_checked_at: new Date().toISOString(),
                            site_check_notes: `${lead.site_check_notes ?? ""} Confirmado manualmente pelo usuário.`.trim(),
                          },
                        })
                      }
                    >
                      <CheckCircle2 /> Confirmar sem site
                    </Button>
                  </Notice>
                </div>
              )}
            </div>

            <div className="surface p-5">
              <p className="eyebrow mb-3">Origem e observações</p>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Fonte dos dados</dt>
                  <dd>{[lead.source, lead.source_detail].filter(Boolean).join(" — ")}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Cadastrado em</dt>
                  <dd>{formatDate(lead.created_at, true)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">CNPJ</dt>
                  <dd>{lead.cnpj ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Responsável</dt>
                  <dd>{lead.assignee ?? "—"}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Observações</dt>
                  <dd className="whitespace-pre-wrap">{lead.notes ?? "—"}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="space-y-4">
            <div className="surface p-5">
              <div className="flex items-center justify-between">
                <p className="eyebrow">Pontuação</p>
                <ScoreBadge score={score.score} showLabel />
              </div>
              <ul className="mt-3 space-y-1.5 text-sm">
                {score.reasons.length ? (
                  score.reasons.map((r) => (
                    <li key={r.label} className="flex justify-between gap-2">
                      <span>{r.label}</span>
                      <span className="tabular text-primary">+{r.points}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-muted-foreground">Nenhum critério atendido ainda.</li>
                )}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">
                Calculada só com dados cadastrados e verificados. 60+ é alta, 35+ é média.
              </p>
            </div>
            <DoNotContactCard leadId={id} active={lead.do_not_contact} reason={lead.do_not_contact_reason} />
          </div>
        </TabsContent>

        <TabsContent value="historico" className="mt-4">
          <History leadId={id} />
        </TabsContent>
        <TabsContent value="tarefas" className="mt-4">
          <Tasks leadId={id} />
        </TabsContent>
        <TabsContent value="ia" className="mt-4">
          <AiPanel lead={lead} />
        </TabsContent>
      </Tabs>

      <LeadFormDialog open={editOpen} onOpenChange={setEditOpen} lead={lead} />
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {lead.name}?</AlertDialogTitle>
            <AlertDialogDescription>Todos os dados, histórico e tarefas desta empresa serão apagados.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={remove}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function DoNotContactCard({ leadId, active, reason }: { leadId: string; active: boolean; reason: string | null }) {
  const update = useUpdateLead();
  const [text, setText] = useState(reason ?? "");
  return (
    <div className="surface p-5">
      <div className="flex items-center gap-2">
        <Ban className="size-4 text-destructive" />
        <p className="eyebrow">Não abordagem (LGPD)</p>
      </div>
      {active ? (
        <>
          <p className="mt-2 text-sm">Esta empresa pediu para não ser contatada.{reason ? ` Motivo: ${reason}` : ""}</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => update.mutate({ id: leadId, patch: { do_not_contact: false } })}>
            Remover bloqueio
          </Button>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted-foreground">Registre aqui se a empresa pedir para não receber mais contatos.</p>
          <Input className="mt-3" placeholder="Motivo (opcional)" value={text} onChange={(e) => setText(e.target.value)} />
          <Button
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={() => update.mutate({ id: leadId, patch: { do_not_contact: true, do_not_contact_reason: text.trim() || null } })}
          >
            Marcar como não abordar
          </Button>
        </>
      )}
    </div>
  );
}

function History({ leadId }: { leadId: string }) {
  const { data } = useQuery(activitiesQuery(leadId));
  const qc = useQueryClient();
  const [kind, setKind] = useState("nota");
  const [content, setContent] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    try {
      await createActivity(leadId, kind, content.trim());
      setContent("");
      qc.invalidateQueries({ queryKey: ["activities", leadId] });
      qc.invalidateQueries({ queryKey: ["lead", leadId] });
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <form onSubmit={add} className="surface h-fit space-y-3 p-5">
        <p className="font-medium">Registrar contato</p>
        <Select value={kind} onValueChange={setKind}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ACTIVITY_KINDS.filter((k) => k.value !== "mudanca_etapa" && k.value !== "ia").map((k) => (
              <SelectItem key={k.value} value={k.value}>
                {k.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Textarea rows={4} placeholder="O que aconteceu?" value={content} onChange={(e) => setContent(e.target.value)} />
        <Button type="submit" className="w-full">
          Adicionar ao histórico
        </Button>
      </form>
      <div className="surface p-5 lg:col-span-2">
        {data?.length ? (
          <ol className="relative space-y-5 border-l pl-5">
            {data.map((a) => (
              <li key={a.id} className="relative">
                <span className="absolute top-1.5 -left-[25px] size-2.5 rounded-full bg-primary ring-4 ring-card" />
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{ACTIVITY_LABEL[a.kind] ?? a.kind}</span>
                  <span className="tabular">{formatDate(a.created_at, true)}</span>
                </div>
                <p className="mt-1 text-sm whitespace-pre-wrap">{a.kind === "mudanca_etapa" ? stageChangeText(a.content) : a.content}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum contato registrado ainda.</p>
        )}
      </div>
    </div>
  );
}

function Tasks({ leadId }: { leadId: string }) {
  const { data } = useQuery(tasksQuery(leadId));
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["tasks"] });

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await createTask(leadId, title.trim(), due || null);
      setTitle("");
      setDue("");
      refresh();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function toggle(taskId: string, done: boolean) {
    try {
      await toggleTask(taskId, done);
      refresh();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function remove(taskId: string) {
    try {
      await deleteTask(taskId);
      refresh();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <div className="surface p-5">
      <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
        <Input placeholder="Próximo passo (ex.: ligar na segunda)" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Input type="date" className="sm:w-44" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Data" />
        <Button type="submit">Adicionar</Button>
      </form>
      <ul className="mt-4 divide-y">
        {data?.length ? (
          data.map((t) => (
            <li key={t.id} className="flex items-center gap-3 py-2.5">
              <Checkbox checked={t.done} onCheckedChange={(v) => toggle(t.id, !!v)} aria-label={`Concluir ${t.title}`} />
              <span className={`flex-1 text-sm ${t.done ? "text-muted-foreground line-through" : ""}`}>{t.title}</span>
              <span className="tabular text-xs text-muted-foreground">{t.due_date ? formatDate(t.due_date + "T12:00:00") : ""}</span>
              <Button variant="ghost" size="icon" aria-label="Excluir tarefa" onClick={() => remove(t.id)}>
                <Trash2 />
              </Button>
            </li>
          ))
        ) : (
          <li className="py-3 text-sm text-muted-foreground">Nenhuma tarefa. Adicione o próximo passo com esta empresa.</li>
        )}
      </ul>
    </div>
  );
}
