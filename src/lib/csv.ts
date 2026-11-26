import Papa from "papaparse";
import { SITE_LABEL, STAGE_LABEL, type Lead } from "./leads";

/** Fields a CSV column can be mapped to, with header synonyms (accent/case-insensitive). */
export const IMPORT_FIELDS = [
  { key: "name", label: "Nome da empresa", required: true, synonyms: ["nome", "empresa", "nome da empresa", "razao social", "nome fantasia", "company", "name"] },
  { key: "segment", label: "Segmento", synonyms: ["segmento", "categoria", "ramo", "atividade", "category", "segment"] },
  { key: "cnpj", label: "CNPJ", synonyms: ["cnpj", "documento"] },
  { key: "state", label: "Estado (UF)", synonyms: ["estado", "uf", "state"] },
  { key: "city", label: "Cidade", synonyms: ["cidade", "municipio", "city"] },
  { key: "neighborhood", label: "Bairro", synonyms: ["bairro", "neighborhood", "distrito"] },
  { key: "postal_code", label: "CEP", synonyms: ["cep", "codigo postal", "zip", "postal code"] },
  { key: "address", label: "Endereço", synonyms: ["endereco", "logradouro", "endereco completo", "address", "rua"] },
  { key: "phone", label: "Telefone", synonyms: ["telefone", "fone", "tel", "phone", "telefone fixo"] },
  { key: "whatsapp", label: "WhatsApp", synonyms: ["whatsapp", "whats", "zap", "celular", "wpp"] },
  { key: "email", label: "E-mail", synonyms: ["email", "e-mail", "e mail", "mail"] },
  { key: "instagram", label: "Instagram", synonyms: ["instagram", "insta", "ig"] },
  { key: "facebook", label: "Facebook", synonyms: ["facebook", "fb"] },
  { key: "website", label: "Site", synonyms: ["site", "website", "url", "pagina", "web", "dominio"] },
  { key: "reviews_count", label: "Nº de avaliações", synonyms: ["avaliacoes", "reviews", "numero de avaliacoes", "qtd avaliacoes"] },
  { key: "notes", label: "Observações", synonyms: ["observacoes", "obs", "notas", "notes", "comentarios"] },
] as const;

export type ImportFieldKey = (typeof IMPORT_FIELDS)[number]["key"];
export type ColumnMapping = Partial<Record<ImportFieldKey, string>>;

export function normalizeHeader(h: string) {
  return h
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function guessMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const used = new Set<string>();
  for (const field of IMPORT_FIELDS) {
    const hit = headers.find(
      (h) => !used.has(h) && (field.synonyms as readonly string[]).includes(normalizeHeader(h)),
    );
    if (hit) {
      mapping[field.key] = hit;
      used.add(hit);
    }
  }
  return mapping;
}

export function applyMapping(rows: Record<string, string>[], mapping: ColumnMapping) {
  return rows.map((row) => {
    const out: Record<string, string> = {};
    for (const [key, header] of Object.entries(mapping)) {
      if (header) out[key] = (row[header] ?? "").trim();
    }
    return out;
  });
}

export function parseCsv(text: string) {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  });
  return { headers: result.meta.fields ?? [], rows: result.data };
}

export const TEMPLATE_CSV =
  "nome,segmento,cnpj,estado,cidade,bairro,cep,endereco,telefone,whatsapp,email,instagram,facebook,site,avaliacoes,observacoes\n";

const EXPORT_COLUMNS: [string, (l: Lead) => unknown][] = [
  ["Nome da empresa", (l) => l.name],
  ["Segmento", (l) => l.segment],
  ["CNPJ", (l) => l.cnpj],
  ["Cidade", (l) => l.city],
  ["Estado", (l) => l.state],
  ["Bairro", (l) => l.neighborhood],
  ["CEP", (l) => l.postal_code],
  ["Endereço", (l) => l.address],
  ["Telefone", (l) => l.phone],
  ["WhatsApp", (l) => l.whatsapp],
  ["E-mail comercial", (l) => l.email],
  ["Instagram", (l) => l.instagram],
  ["Facebook", (l) => l.facebook],
  ["Site", (l) => l.website],
  ["Situação do site", (l) => SITE_LABEL[l.site_status]],
  ["Detalhe da verificação", (l) => l.site_check_notes],
  ["Fonte dos dados", (l) => [l.source, l.source_detail].filter(Boolean).join(" — ")],
  ["Data da última verificação", (l) => l.site_checked_at?.slice(0, 10)],
  ["Status comercial", (l) => STAGE_LABEL[l.stage]],
  ["Pontuação", (l) => l.score],
  ["Responsável", (l) => l.assignee],
  ["Não abordar", (l) => (l.do_not_contact ? "Sim" : "")],
  ["Observações", (l) => l.notes],
];

export function leadsToCsv(leads: Lead[]) {
  return Papa.unparse({
    fields: EXPORT_COLUMNS.map(([h]) => h),
    data: leads.map((l) => EXPORT_COLUMNS.map(([, get]) => get(l) ?? "")),
  });
}

export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob(["\uFEFF" + text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
