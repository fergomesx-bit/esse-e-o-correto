export type LeadStage =
  | "novo"
  | "qualificado"
  | "primeiro_contato"
  | "aguardando"
  | "respondeu"
  | "reuniao"
  | "proposta"
  | "negociacao"
  | "convertido"
  | "perdido";

export type SiteStatus =
  | "nao_verificado"
  | "sem_site_identificado"
  | "sem_site_confirmado"
  | "possui_site"
  | "fora_do_ar"
  | "desatualizado";

export type Lead = {
  id: string;
  owner_id: string;
  name: string;
  segment: string | null;
  cnpj: string | null;
  cnpj_norm: string | null;
  country: string;
  state: string | null;
  city: string | null;
  neighborhood: string | null;
  postal_code: string | null;
  address: string | null;
  phone: string | null;
  phone_norm: string | null;
  whatsapp: string | null;
  email: string | null;
  instagram: string | null;
  facebook: string | null;
  website: string | null;
  domain_norm: string | null;
  has_google_business: boolean;
  reviews_count: number | null;
  site_status: SiteStatus;
  site_check_notes: string | null;
  site_checked_at: string | null;
  source: string;
  source_detail: string | null;
  stage: LeadStage;
  assignee: string | null;
  notes: string | null;
  do_not_contact: boolean;
  do_not_contact_reason: string | null;
  score: number;
  contacted_at: string | null;
  responded_at: string | null;
  meeting_at: string | null;
  converted_at: string | null;
  last_activity_at: string | null;
  created_at: string;
  updated_at: string;
};

export type LeadInsert = Partial<Lead> & { name: string };
export type LeadUpdate = Partial<Lead>;

export type LeadActivity = {
  id: string;
  owner_id: string;
  lead_id: string;
  kind: string;
  content: string;
  created_at: string;
};

export type LeadTask = {
  id: string;
  owner_id: string;
  lead_id: string;
  title: string;
  due_date: string | null;
  done: boolean;
  created_at: string;
};

export type UserSettings = {
  owner_id: string;
  sender_name: string | null;
  company_name: string | null;
  offer_description: string | null;
  signature: string | null;
  updated_at: string;
};

export const STAGES: { value: LeadStage; label: string }[] = [
  { value: "novo", label: "Novo lead" },
  { value: "qualificado", label: "Lead qualificado" },
  { value: "primeiro_contato", label: "Primeiro contato" },
  { value: "aguardando", label: "Aguardando resposta" },
  { value: "respondeu", label: "Respondeu" },
  { value: "reuniao", label: "Reunião agendada" },
  { value: "proposta", label: "Proposta enviada" },
  { value: "negociacao", label: "Negociação" },
  { value: "convertido", label: "Cliente convertido" },
  { value: "perdido", label: "Perdido" },
];

export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.value, s.label])) as Record<
  LeadStage,
  string
>;

export type Tone = "success" | "signal" | "info" | "danger" | "muted" | "primary";

export const SITE_STATUS: { value: SiteStatus; label: string; description: string; tone: Tone }[] = [
  {
    value: "sem_site_confirmado",
    label: "Sem site confirmado",
    description: "Nenhum site oficial encontrado após as verificações e confirmado por você.",
    tone: "signal",
  },
  {
    value: "sem_site_identificado",
    label: "Sem site identificado",
    description: "Não encontramos site, mas ainda não há confirmação absoluta.",
    tone: "signal",
  },
  {
    value: "fora_do_ar",
    label: "Site fora do ar",
    description: "Existe um endereço, mas ele não respondeu na verificação.",
    tone: "danger",
  },
  {
    value: "desatualizado",
    label: "Site desatualizado",
    description: "O site responde, mas sem segurança (https), sem versão para celular ou com rodapé antigo.",
    tone: "info",
  },
  {
    value: "possui_site",
    label: "Possui site",
    description: "Um domínio próprio associado à empresa respondeu normalmente.",
    tone: "success",
  },
  {
    value: "nao_verificado",
    label: "Não verificado",
    description: "Ainda não foi possível verificar.",
    tone: "muted",
  },
];

export const SITE_LABEL = Object.fromEntries(SITE_STATUS.map((s) => [s.value, s.label])) as Record<
  SiteStatus,
  string
>;
export const SITE_TONE = Object.fromEntries(SITE_STATUS.map((s) => [s.value, s.tone])) as Record<
  SiteStatus,
  Tone
>;

export const SEGMENTS = [
  "Clínicas de estética",
  "Clínicas odontológicas",
  "Consultórios médicos",
  "Salões de beleza",
  "Barbearias",
  "Academias",
  "Restaurantes",
  "Escritórios de advocacia",
  "Imobiliárias",
  "Contabilidades",
  "Oficinas",
  "Pequenas empresas",
  "Outros segmentos",
];

export const BR_STATES = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

export const ACTIVITY_KINDS: { value: string; label: string }[] = [
  { value: "nota", label: "Anotação" },
  { value: "ligacao", label: "Ligação" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "E-mail" },
  { value: "instagram", label: "Instagram" },
  { value: "reuniao", label: "Reunião" },
  { value: "ia", label: "Texto do Assistente" },
  { value: "mudanca_etapa", label: "Mudança de etapa" },
];
export const ACTIVITY_LABEL = Object.fromEntries(ACTIVITY_KINDS.map((k) => [k.value, k.label]));

/** Trimmed string or null, so "empty" is always stored the same way. */
export function clean(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
}

export function digits(v: string | null | undefined) {
  return (v ?? "").replace(/\D/g, "");
}

/** wa.me link; assumes Brazil (+55) when the number has no country code. */
export function whatsappLink(number: string | null | undefined, text?: string) {
  let d = digits(number);
  if (!d) return null;
  if (d.length <= 11) d = `55${d}`;
  return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function instagramLink(handle: string | null | undefined) {
  const h = clean(handle);
  if (!h) return null;
  if (/^https?:\/\//i.test(h)) return h;
  return `https://instagram.com/${h.replace(/^@/, "")}`;
}

export function externalLink(url: string | null | undefined) {
  const u = clean(url);
  if (!u) return null;
  return /^https?:\/\//i.test(u) ? u : `https://${u}`;
}

export function formatDate(v: string | null | undefined, withTime = false) {
  if (!v) return "—";
  const d = new Date(v);
  return d.toLocaleDateString("pt-BR", withTime ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "short" });
}
