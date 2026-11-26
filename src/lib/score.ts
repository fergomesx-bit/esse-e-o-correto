import type { Lead } from "./leads";

/**
 * Opportunity score. These rules are mirrored in the database function
 * public.compute_lead_score (used for sorting); change both together.
 * Only uses data stored on the lead, so every point is verifiable.
 */
export const HIGH_POTENTIAL_SEGMENTS = [
  "Clínicas de estética",
  "Clínicas odontológicas",
  "Consultórios médicos",
  "Escritórios de advocacia",
  "Imobiliárias",
  "Contabilidades",
];
export const MEDIUM_POTENTIAL_SEGMENTS = [
  "Salões de beleza",
  "Barbearias",
  "Academias",
  "Restaurantes",
  "Oficinas",
];

export type ScoreInput = Pick<
  Lead,
  "site_status" | "whatsapp" | "phone" | "instagram" | "email" | "has_google_business" | "reviews_count" | "segment"
>;

export type ScoreLevel = "alta" | "media" | "baixa";

export const LEVEL_LABEL: Record<ScoreLevel, string> = {
  alta: "Oportunidade alta",
  media: "Oportunidade média",
  baixa: "Oportunidade baixa",
};

export function scoreLevel(score: number): ScoreLevel {
  if (score >= 60) return "alta";
  if (score >= 35) return "media";
  return "baixa";
}

const has = (v: string | null | undefined) => !!v && v.trim() !== "";

export function explainScore(l: ScoreInput) {
  const reasons: { label: string; points: number }[] = [];
  const add = (label: string, points: number) => reasons.push({ label, points });

  switch (l.site_status) {
    case "sem_site_confirmado":
      add("Sem site confirmado", 30);
      break;
    case "fora_do_ar":
      add("Site fora do ar", 25);
      break;
    case "sem_site_identificado":
      add("Sem site identificado", 22);
      break;
    case "desatualizado":
      add("Site desatualizado", 18);
      break;
  }
  if (has(l.whatsapp)) add("WhatsApp público", 20);
  else if (has(l.phone)) add("Telefone disponível", 8);
  if (has(l.instagram)) add("Perfil no Instagram", 10);
  if (has(l.email)) add("E-mail comercial", 5);
  const reviews = l.reviews_count ?? 0;
  if (l.has_google_business || reviews > 0) add("Presença comercial (Google/avaliações)", 10);
  if (reviews >= 20) add("20+ avaliações", 5);
  if (l.segment && HIGH_POTENTIAL_SEGMENTS.includes(l.segment)) add("Segmento com alto potencial", 15);
  else if (l.segment && MEDIUM_POTENTIAL_SEGMENTS.includes(l.segment)) add("Segmento com potencial", 8);

  const score = reasons.reduce((s, r) => s + r.points, 0);
  return { score, level: scoreLevel(score), reasons };
}
