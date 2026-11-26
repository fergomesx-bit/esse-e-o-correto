import type { SiteStatus } from "./leads";

/** Hosts that are profiles or directories, never the company's own site. */
const NOT_OWN_SITE_HOSTS = [
  "instagram.com",
  "facebook.com",
  "fb.com",
  "fb.me",
  "wa.me",
  "whatsapp.com",
  "api.whatsapp.com",
  "linktr.ee",
  "linkin.bio",
  "google.com",
  "goo.gl",
  "g.page",
  "business.site",
  "tiktok.com",
  "youtube.com",
  "linkedin.com",
  "twitter.com",
  "x.com",
  "ifood.com.br",
  "doctoralia.com.br",
  "booksy.com",
];

export function normalizeUrl(raw: string | null | undefined): URL | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (!url.hostname.includes(".")) return null;
    return url;
  } catch {
    return null;
  }
}

export function isNotOwnSite(url: URL) {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  return NOT_OWN_SITE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

export function isPrivateHost(host: string) {
  const h = host.toLowerCase();
  return (
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    /^127\./.test(h) ||
    /^10\./.test(h) ||
    /^192\.168\./.test(h) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    /^169\.254\./.test(h) ||
    /^0\./.test(h) ||
    h.startsWith("[")
  );
}

export type SiteCheckResult = { status: SiteStatus; notes: string[] };

/** Classifies a page that responded, from its HTML and final URL. */
export function analyzeHtml(html: string, finalUrl: string, now = new Date()): SiteCheckResult {
  const notes: string[] = [];
  const problems: string[] = [];
  if (!finalUrl.startsWith("https:")) problems.push("sem conexão segura (https)");
  if (!/<meta[^>]+name\s*=\s*["']?viewport/i.test(html)) problems.push("sem versão adaptada para celular");

  const years = [...html.matchAll(/(?:©|&copy;|&#169;|copyright)\s*(?:\d{4}\s*[-–—]\s*)?(\d{4})/gi)]
    .map((m) => Number(m[1]))
    .filter((y) => y > 1990 && y <= now.getFullYear());
  if (years.length) {
    const latest = Math.max(...years);
    if (latest < now.getFullYear() - 2) problems.push(`rodapé com ano ${latest}`);
  }

  if (problems.length) {
    notes.push(`Site respondeu, mas: ${problems.join(", ")}.`);
    return { status: "desatualizado", notes };
  }
  notes.push("Site próprio respondeu normalmente.");
  return { status: "possui_site", notes };
}

/** Classification when the lead has no usable own-site address. */
export function classifyWithoutSite(lead: {
  instagram?: string | null;
  facebook?: string | null;
  has_google_business?: boolean | null;
}): SiteCheckResult {
  const found: string[] = [];
  if (lead.instagram?.trim()) found.push("Instagram");
  if (lead.facebook?.trim()) found.push("Facebook");
  if (lead.has_google_business) found.push("Google Business");
  return {
    status: "sem_site_identificado",
    notes: [
      "Nenhum site próprio informado.",
      found.length ? `Presença encontrada só em: ${found.join(", ")} (não contam como site).` : "Nenhum perfil social cadastrado.",
    ],
  };
}

async function tryFetch(url: string) {
  return fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(10000),
    headers: {
      "user-agent": "Mozilla/5.0 (compatible; LeadHunterSiteCheck/1.0)",
      accept: "text/html,application/xhtml+xml",
    },
  });
}

/** Server-side only: fetches the address and classifies it. */
export async function runSiteCheck(lead: {
  website: string | null;
  instagram?: string | null;
  facebook?: string | null;
  has_google_business?: boolean | null;
}): Promise<SiteCheckResult> {
  const url = normalizeUrl(lead.website);
  if (!url) return classifyWithoutSite(lead);
  if (isNotOwnSite(url)) {
    const r = classifyWithoutSite(lead);
    return { status: r.status, notes: [`O endereço ${url.hostname} é perfil ou diretório, não site próprio.`, ...r.notes.slice(1)] };
  }
  if (isPrivateHost(url.hostname)) {
    return { status: "nao_verificado", notes: ["Endereço inválido para verificação."] };
  }

  let res: Response;
  try {
    res = await tryFetch(url.href);
  } catch {
    try {
      const httpUrl = new URL(url.href);
      httpUrl.protocol = "http:";
      res = await tryFetch(httpUrl.href);
    } catch (e) {
      const timeout = e instanceof Error && e.name === "TimeoutError";
      return {
        status: "fora_do_ar",
        notes: [timeout ? `${url.hostname} não respondeu em 10 segundos.` : `Não foi possível conectar em ${url.hostname}.`],
      };
    }
  }

  if ([401, 403, 429].includes(res.status)) {
    return {
      status: "possui_site",
      notes: [`${url.hostname} existe, mas bloqueou a análise automática (código ${res.status}).`],
    };
  }
  if (!res.ok) {
    return { status: "fora_do_ar", notes: [`${url.hostname} respondeu com erro ${res.status}.`] };
  }
  const html = (await res.text()).slice(0, 600_000);
  return analyzeHtml(html, res.url || url.href);
}
