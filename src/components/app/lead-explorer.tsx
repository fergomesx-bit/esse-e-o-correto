import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Facebook,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Radar,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { auth } from "@/lib/firebase";
import { bulkUpdateLeadStage, deleteLeads, updateLead } from "@/lib/firestore-data";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
import { cn } from "@/lib/utils";
import { BR_STATES, SEGMENTS, SITE_STATUS, STAGES, formatDate, type Lead, type LeadStage } from "@/lib/leads";
import {
  EMPTY_FILTERS,
  fetchAllLeads,
  leadsQuery,
  useInvalidateLeads,
  type ContactFilter,
  type LeadFilters,
  type PresenceFilter,
  type SortKey,
} from "@/lib/queries";
import { downloadText, leadsToCsv } from "@/lib/csv";
import { checkLeadWebsite } from "@/lib/site-check.functions";
import { EmptyState, Pill, ScoreBadge, SiteBadge, StageBadge } from "./ui-bits";

const PRESENCE: { value: PresenceFilter; label: string }[] = [
  { value: "so_instagram", label: "Somente Instagram" },
  { value: "so_facebook", label: "Somente Facebook" },
  { value: "google_business", label: "Tem Google Business" },
];
const CONTACT: { value: ContactFilter; label: string }[] = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "phone", label: "Telefone" },
  { value: "email", label: "E-mail" },
  { value: "instagram", label: "Instagram" },
  { value: "address", label: "Endereço comercial" },
];
const SORTS: { value: `${SortKey}:${"asc" | "desc"}`; label: string }[] = [
  { value: "score:desc", label: "Maior oportunidade" },
  { value: "created_at:desc", label: "Mais recentes" },
  { value: "name:asc", label: "Nome (A–Z)" },
  { value: "city:asc", label: "Cidade (A–Z)" },
  { value: "site_checked_at:desc", label: "Verificação mais recente" },
];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

function toggle<T>(list: T[], v: T) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function activeFilterCount(f: LeadFilters, preset: Partial<LeadFilters>) {
  let n = 0;
  for (const k of ["country", "state", "city", "neighborhood", "postal_code", "stage"] as const) if (f[k] && f[k] !== preset[k]) n++;
  for (const k of ["segments", "site", "presence", "contact"] as const) if (f[k].length && f[k] !== preset[k]) n += f[k].length;
  return n;
}

function ContactIcons({ lead }: { lead: Lead }) {
  const items = [
    [lead.whatsapp, MessageCircle, "WhatsApp"],
    [lead.phone, Phone, "Telefone"],
    [lead.email, Mail, "E-mail"],
    [lead.instagram, Instagram, "Instagram"],
    [lead.facebook, Facebook, "Facebook"],
    [lead.address, MapPin, "Endereço"],
  ] as const;
  return (
    <div className="flex items-center gap-1.5">
      {items.map(([v, Icon, label]) => (
        <Icon
          key={label}
          aria-label={v ? `${label} disponível` : `Sem ${label}`}
          className={cn("size-3.5", v ? "text-primary" : "text-border")}
        />
      ))}
    </div>
  );
}

export function LeadExplorer({
  preset = {},
  defaultOpenFilters = false,
  emptyAction,
}: {
  preset?: Partial<LeadFilters>;
  defaultOpenFilters?: boolean;
  emptyAction?: React.ReactNode;
}) {
  const initial = useMemo(() => ({ ...EMPTY_FILTERS, ...preset }), [preset]);
  const [filters, setFilters] = useState<LeadFilters>(initial);
  const [showFilters, setShowFilters] = useState(defaultOpenFilters);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const debounced = useDebounced(filters);
  const { data, isFetching, error } = useQuery(leadsQuery(debounced));
  const invalidate = useInvalidateLeads();
  const checkSite = useServerFn(checkLeadWebsite);

  const rows = data?.rows ?? [];
  const count = data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(count / filters.pageSize));
  const update = (patch: Partial<LeadFilters>) => setFilters((f) => ({ ...f, page: 0, ...patch }));
  const nFilters = activeFilterCount(filters, preset);
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  useEffect(() => setSelected(new Set()), [debounced]);

  async function verifySites() {
    const targets = selected.size ? rows.filter((r) => selected.has(r.id)) : rows.filter((r) => r.site_status === "nao_verificado");
    if (!targets.length) return toast.info("Nenhuma empresa nesta página aguarda verificação. Selecione as que deseja verificar.");
    setBusy("verify");
    const id = toast.loading(`Verificando 0 de ${targets.length}…`);
    const idToken = (await auth.currentUser?.getIdToken()) ?? "";
    let ok = 0;
    for (const [i, lead] of targets.entries()) {
      try {
        const res = await checkSite({
          data: {
            leadId: lead.id,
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
        await updateLead(lead.id, {
          site_status: res.status,
          site_check_notes: res.notes,
          site_checked_at: res.checkedAt,
        });
        ok++;
      } catch (e) {
        console.error(e);
      }
      toast.loading(`Verificando ${i + 1} de ${targets.length}…`, { id });
    }
    toast.success(`${ok} de ${targets.length} empresas verificadas.`, { id });
    setBusy(null);
    setSelected(new Set());
    invalidate();
  }

  async function moveStage(stage: LeadStage) {
    setBusy("stage");
    try {
      await bulkUpdateLeadStage([...selected], stage);
      toast.success("Etapa atualizada.");
      setSelected(new Set());
      invalidate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function deleteSelected() {
    setBusy("delete");
    try {
      await deleteLeads([...selected]);
      toast.success("Empresas excluídas.");
      setSelected(new Set());
      invalidate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
      setConfirmDelete(false);
    }
  }

  async function exportCsv() {
    setBusy("export");
    try {
      const all = await fetchAllLeads(filters);
      downloadText(`leads-${new Date().toISOString().slice(0, 10)}.csv`, leadsToCsv(all));
      toast.success(`${all.length} empresas exportadas.`);
    } catch (e) {
      toast.error((e as Error).message);
    }
    setBusy(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.q}
            onChange={(e) => update({ q: e.target.value })}
            placeholder="Buscar por nome ou CNPJ"
            className="bg-card pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant={showFilters ? "secondary" : "outline"} onClick={() => setShowFilters((s) => !s)}>
            <SlidersHorizontal /> Filtros
            {nFilters > 0 && <span className="tabular rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground">{nFilters}</span>}
          </Button>
          <Select
            value={`${filters.sort}:${filters.dir}`}
            onValueChange={(v) => {
              const [sort, dir] = v.split(":") as [SortKey, "asc" | "desc"];
              update({ sort, dir });
            }}
          >
            <SelectTrigger className="w-52 bg-card">
              <ArrowDownUp className="size-3.5 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={verifySites} disabled={!!busy}>
            <Radar /> Verificar sites{selected.size ? ` (${selected.size})` : ""}
          </Button>
          <Button variant="outline" onClick={exportCsv} disabled={!!busy || count === 0}>
            <Download /> Exportar CSV
          </Button>
        </div>
      </div>

      {showFilters && (
        <div className="surface grid gap-5 p-5 lg:grid-cols-2">
          <div className="space-y-2">
            <p className="eyebrow">Localização</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Input placeholder="País" value={filters.country} onChange={(e) => update({ country: e.target.value })} />
              <Select value={filters.state || "all"} onValueChange={(v) => update({ state: v === "all" ? "" : v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os estados</SelectItem>
                  {BR_STATES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input placeholder="Cidade" value={filters.city} onChange={(e) => update({ city: e.target.value })} />
              <Input placeholder="Bairro" value={filters.neighborhood} onChange={(e) => update({ neighborhood: e.target.value })} />
              <Input placeholder="CEP" value={filters.postal_code} onChange={(e) => update({ postal_code: e.target.value })} />
              <Select value={filters.stage || "all"} onValueChange={(v) => update({ stage: v === "all" ? "" : (v as LeadStage) })}>
                <SelectTrigger>
                  <SelectValue placeholder="Etapa" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as etapas</SelectItem>
                  {STAGES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <p className="eyebrow">Segmentos</p>
            <div className="flex flex-wrap gap-1.5">
              {SEGMENTS.map((s) => (
                <Chip key={s} active={filters.segments.includes(s)} onClick={() => update({ segments: toggle(filters.segments, s) })}>
                  {s}
                </Chip>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="eyebrow">Presença digital</p>
            <div className="flex flex-wrap gap-1.5">
              {SITE_STATUS.map((s) => (
                <Chip key={s.value} active={filters.site.includes(s.value)} onClick={() => update({ site: toggle(filters.site, s.value) })}>
                  {s.label}
                </Chip>
              ))}
              {PRESENCE.map((p) => (
                <Chip key={p.value} active={filters.presence.includes(p.value)} onClick={() => update({ presence: toggle(filters.presence, p.value) })}>
                  {p.label}
                </Chip>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="eyebrow">Possui contato</p>
            <div className="flex flex-wrap gap-1.5">
              {CONTACT.map((c) => (
                <Chip key={c.value} active={filters.contact.includes(c.value)} onClick={() => update({ contact: toggle(filters.contact, c.value) })}>
                  {c.label}
                </Chip>
              ))}
            </div>
            {nFilters > 0 && (
              <Button variant="ghost" size="sm" className="mt-2" onClick={() => setFilters(initial)}>
                <X /> Limpar filtros
              </Button>
            )}
          </div>
        </div>
      )}

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-primary-soft px-3 py-2 text-sm">
          <span className="font-medium">{selected.size} selecionadas</span>
          <Select onValueChange={(v) => moveStage(v as LeadStage)}>
            <SelectTrigger className="h-8 w-48 bg-card">
              <SelectValue placeholder="Mover para etapa…" />
            </SelectTrigger>
            <SelectContent>
              {STAGES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 /> Excluir
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Limpar seleção
          </Button>
        </div>
      )}

      {error ? (
        <EmptyState title="Não foi possível carregar as empresas" description={(error as Error).message} />
      ) : data && count === 0 ? (
        <EmptyState
          icon={<Search className="size-5" />}
          title={nFilters || filters.q ? "Nenhuma empresa com esses filtros" : "Nenhuma empresa por aqui ainda"}
          description={
            nFilters || filters.q
              ? "Tente remover alguns filtros."
              : "Importe uma planilha ou cadastre empresas manualmente para começar."
          }
          action={!(nFilters || filters.q) ? emptyAction : undefined}
        />
      ) : (
        <div className="surface overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Selecionar todas"
                      checked={allSelected}
                      onCheckedChange={(v) => setSelected(v ? new Set(rows.map((r) => r.id)) : new Set())}
                    />
                  </TableHead>
                  <TableHead>Empresa</TableHead>
                  <TableHead>Local</TableHead>
                  <TableHead>Contatos</TableHead>
                  <TableHead>Situação do site</TableHead>
                  <TableHead>Oportunidade</TableHead>
                  <TableHead>Etapa</TableHead>
                  <TableHead>Verificado em</TableHead>
                  <TableHead>Fonte</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className={cn(isFetching && "opacity-60 transition-opacity")}>
                {!data
                  ? Array.from({ length: 6 }).map((_, i) => (
                      <TableRow key={i}>
                        <TableCell colSpan={9}>
                          <div className="h-5 animate-pulse rounded bg-muted" />
                        </TableCell>
                      </TableRow>
                    ))
                  : rows.map((lead) => (
                      <TableRow key={lead.id} data-state={selected.has(lead.id) ? "selected" : undefined}>
                        <TableCell>
                          <Checkbox
                            aria-label={`Selecionar ${lead.name}`}
                            checked={selected.has(lead.id)}
                            onCheckedChange={() =>
                              setSelected((s) => {
                                const n = new Set(s);
                                if (n.has(lead.id)) n.delete(lead.id);
                                else n.add(lead.id);
                                return n;
                              })
                            }
                          />
                        </TableCell>
                        <TableCell className="max-w-64">
                          <Link to="/leads/$id" params={{ id: lead.id }} className="font-medium hover:text-primary hover:underline">
                            {lead.name}
                          </Link>
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            {lead.segment ?? "Sem segmento"}
                            {lead.do_not_contact && <Pill tone="danger">Não abordar</Pill>}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm whitespace-nowrap text-muted-foreground">
                          {[lead.city, lead.state].filter(Boolean).join("/") || "—"}
                        </TableCell>
                        <TableCell>
                          <ContactIcons lead={lead} />
                        </TableCell>
                        <TableCell>
                          <SiteBadge status={lead.site_status} />
                        </TableCell>
                        <TableCell>
                          <ScoreBadge score={lead.score} showLabel />
                        </TableCell>
                        <TableCell>
                          <StageBadge stage={lead.stage} />
                        </TableCell>
                        <TableCell className="tabular text-xs whitespace-nowrap text-muted-foreground">
                          {formatDate(lead.site_checked_at)}
                        </TableCell>
                        <TableCell className="max-w-40 truncate text-xs text-muted-foreground">
                          {lead.source_detail ?? lead.source}
                        </TableCell>
                      </TableRow>
                    ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between border-t px-4 py-2.5 text-sm text-muted-foreground">
            <span>
              <span className="tabular">{count}</span> empresas
            </span>
            <div className="flex items-center gap-2">
              <span className="tabular text-xs">
                {filters.page + 1} / {pages}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Página anterior"
                disabled={filters.page === 0}
                onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
              >
                <ChevronLeft />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Próxima página"
                disabled={filters.page + 1 >= pages}
                onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        </div>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {selected.size} empresas?</AlertDialogTitle>
            <AlertDialogDescription>O histórico e as tarefas delas também serão apagados. Não dá para desfazer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={deleteSelected}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
