import { SITE_LABEL, STAGE_LABEL, type Lead, type LeadActivity, type UserSettings } from "../leads";

export const AI_ACTIONS = [
  { value: "analise", label: "Analisar empresa", hint: "Perfil comercial e oportunidades de melhoria digital" },
  { value: "whatsapp", label: "Mensagem de WhatsApp", hint: "Primeira abordagem curta e natural" },
  { value: "instagram", label: "Mensagem de Instagram", hint: "Direct curto para o perfil da empresa" },
  { value: "email", label: "E-mail de apresentação", hint: "Assunto e corpo do e-mail" },
  { value: "argumentos", label: "Argumentos para o site", hint: "Por que esta empresa ganharia com um site" },
  { value: "followup", label: "Follow-up", hint: "Retomar a conversa sem ser insistente" },
  { value: "resumo", label: "Resumir histórico", hint: "O que já aconteceu e próximo passo" },
] as const;

export type AiAction = (typeof AI_ACTIONS)[number]["value"];
export const MESSAGE_ACTIONS: AiAction[] = ["whatsapp", "instagram", "email", "followup"];

export const SYSTEM_PROMPT = `Você é um assistente de prospecção comercial de uma pessoa que vende criação de sites, landing pages e presença digital para pequenas empresas no Brasil.

Regras obrigatórias:
- Use SOMENTE os dados fornecidos sobre a empresa. Nunca invente avaliações, números, nomes de pessoas, serviços, horários ou fatos.
- Se um dado não estiver disponível, não o mencione e não crie espaços como [nome].
- Situação "Sem site identificado" não é certeza: use frases cuidadosas como "não encontrei um site de vocês".
- Perfil de Instagram, Facebook ou Google não é site próprio.
- Escreva em português do Brasil, tom natural, cordial e profissional. Sem exageros, sem promessas de resultado, sem urgência artificial, no máximo um emoji em mensagens de WhatsApp/Instagram.
- Mensagens de WhatsApp e Instagram: até 600 caracteres. E-mails: assunto + até 150 palavras.
- Entregue apenas o texto pedido, pronto para copiar, sem comentários sobre o que você fez.`;

function line(label: string, value: unknown) {
  if (value === null || value === undefined || value === "" || value === false) return null;
  return `- ${label}: ${value === true ? "sim" : value}`;
}

export function describeLead(lead: Lead) {
  return [
    line("Nome", lead.name),
    line("Segmento", lead.segment),
    line("Cidade", [lead.city, lead.state].filter(Boolean).join("/")),
    line("Bairro", lead.neighborhood),
    line("Situação do site", SITE_LABEL[lead.site_status]),
    line("Detalhe da verificação do site", lead.site_check_notes),
    line("Site informado", lead.website),
    line("Instagram", lead.instagram),
    line("Facebook", lead.facebook),
    line("Tem perfil no Google Business", lead.has_google_business),
    line("Número de avaliações", lead.reviews_count),
    line("WhatsApp disponível", !!lead.whatsapp),
    line("E-mail disponível", !!lead.email),
    line("Etapa no funil", STAGE_LABEL[lead.stage]),
    line("Observações do vendedor", lead.notes),
  ]
    .filter(Boolean)
    .join("\n");
}

export function describeSender(s: UserSettings | null) {
  if (!s) return "Remetente: não informado (não assine com nome).";
  return [
    line("Nome do remetente", s.sender_name),
    line("Empresa do remetente", s.company_name),
    line("Oferta do remetente", s.offer_description),
    line("Assinatura", s.signature),
  ]
    .filter(Boolean)
    .join("\n");
}

export function describeHistory(acts: Pick<LeadActivity, "kind" | "content" | "created_at">[]) {
  if (!acts.length) return "Nenhum contato registrado até agora.";
  return acts
    .slice(0, 30)
    .map((a) => `- ${a.created_at.slice(0, 10)} [${a.kind}] ${a.content.slice(0, 600)}`)
    .join("\n");
}

const TASKS: Record<AiAction, string> = {
  analise:
    "Faça uma análise curta do perfil comercial desta empresa: 1) o que os dados mostram sobre a presença digital, 2) até 4 oportunidades de melhoria digital concretas, 3) a melhor forma de abordagem (canal e ângulo). Use tópicos.",
  whatsapp: "Escreva uma primeira mensagem de WhatsApp para abordar esta empresa oferecendo um site.",
  instagram: "Escreva uma mensagem de direct do Instagram para abordar esta empresa oferecendo um site.",
  email: "Escreva um e-mail de apresentação. Primeira linha: 'Assunto: ...'. Depois o corpo.",
  argumentos:
    "Liste de 4 a 6 argumentos objetivos, específicos para este segmento e situação, para oferecer um site a esta empresa. Use tópicos curtos.",
  followup:
    "Escreva uma mensagem de follow-up curta, considerando o histórico, para retomar a conversa sem pressionar. Use o mesmo canal do último contato quando houver.",
  resumo:
    "Resuma o histórico de contatos em até 5 tópicos e termine com 'Próximo passo sugerido: ...'.",
};

export function buildPrompt(action: AiAction, lead: Lead, settings: UserSettings | null, history: string, extra?: string) {
  return `${TASKS[action]}

Dados da empresa:
${describeLead(lead)}

Quem está enviando:
${describeSender(settings)}

Histórico de contatos (mais recente primeiro):
${history}
${extra?.trim() ? `\nInstrução adicional do usuário: ${extra.trim().slice(0, 500)}` : ""}`;
}
