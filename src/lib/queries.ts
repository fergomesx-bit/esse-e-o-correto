import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  computeLeadStats,
  fetchActivities,
  fetchAllLeadsFromFirestore,
  fetchLeadById,
  fetchLeadsFromFirestore,
  fetchTasks,
  fetchUpcomingTasks,
  fetchUserSettings,
  updateLead,
} from "./firestore-data";
import type { LeadStage, LeadUpdate, SiteStatus } from "./leads";

export type PresenceFilter = "so_instagram" | "so_facebook" | "google_business";
export type ContactFilter = "whatsapp" | "phone" | "email" | "instagram" | "address";
export type SortKey = "score" | "created_at" | "name" | "city" | "site_checked_at";

export type LeadFilters = {
  q: string;
  country: string;
  state: string;
  city: string;
  neighborhood: string;
  postal_code: string;
  segments: string[];
  site: SiteStatus[];
  presence: PresenceFilter[];
  contact: ContactFilter[];
  stage: LeadStage | "";
  sort: SortKey;
  dir: "asc" | "desc";
  page: number;
  pageSize: number;
};

export const EMPTY_FILTERS: LeadFilters = {
  q: "",
  country: "",
  state: "",
  city: "",
  neighborhood: "",
  postal_code: "",
  segments: [],
  site: [],
  presence: [],
  contact: [],
  stage: "",
  sort: "score",
  dir: "desc",
  page: 0,
  pageSize: 25,
};

export const fetchLeads = fetchLeadsFromFirestore;
export const fetchAllLeads = fetchAllLeadsFromFirestore;

export const leadsQuery = (f: LeadFilters) =>
  queryOptions({ queryKey: ["leads", f], queryFn: () => fetchLeads(f), placeholderData: (p) => p });

export const leadQuery = (id: string) =>
  queryOptions({
    queryKey: ["lead", id],
    queryFn: () => fetchLeadById(id),
  });

export const activitiesQuery = (leadId: string) =>
  queryOptions({
    queryKey: ["activities", leadId],
    queryFn: () => fetchActivities(leadId),
  });

export const tasksQuery = (leadId: string) =>
  queryOptions({
    queryKey: ["tasks", leadId],
    queryFn: () => fetchTasks(leadId),
  });

export const upcomingTasksQuery = () =>
  queryOptions({
    queryKey: ["tasks", "upcoming"],
    queryFn: () => fetchUpcomingTasks(6),
  });

export type LeadStats = {
  total: number;
  sem_site: number;
  com_site: number;
  desatualizado: number;
  nao_verificado: number;
  com_whatsapp: number;
  com_telefone: number;
  nao_contatados: number;
  contatados: number;
  responderam: number;
  reunioes: number;
  convertidos: number;
  oportunidade_alta: number;
  by_stage: Partial<Record<LeadStage, number>>;
  by_site: Partial<Record<SiteStatus, number>>;
  by_segment: { label: string; total: number; sem_site: number }[];
  by_city: { label: string; total: number }[];
  weekly: { week: string; novos: number; contatos: number; convertidos: number }[];
};

export const statsQuery = () =>
  queryOptions({
    queryKey: ["stats"],
    queryFn: () => computeLeadStats(),
  });

export const settingsQuery = () =>
  queryOptions({
    queryKey: ["settings"],
    queryFn: () => fetchUserSettings(),
  });

export function useInvalidateLeads() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["leads"] });
    qc.invalidateQueries({ queryKey: ["lead"] });
    qc.invalidateQueries({ queryKey: ["stats"] });
    qc.invalidateQueries({ queryKey: ["crm"] });
    qc.invalidateQueries({ queryKey: ["activities"] });
  };
}

export function useUpdateLead() {
  const invalidate = useInvalidateLeads();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: LeadUpdate }) => {
      await updateLead(id, patch);
    },
    onSuccess: invalidate,
  });
}

export function duplicateMessage(message: string) {
  if (message.includes("leads_unique_cnpj")) return "Já existe uma empresa com este CNPJ.";
  if (message.includes("leads_unique_phone")) return "Já existe uma empresa com este telefone.";
  if (message.includes("leads_unique_domain")) return "Já existe uma empresa com este site.";
  return message;
}
