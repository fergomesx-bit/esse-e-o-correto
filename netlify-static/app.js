import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
  projectId: "gen-lang-client-0791829196",
  appId: "1:429587808205:web:95be806457b493fe014e84",
  apiKey: "AIzaSyDlNFn0Lf0LoQMtzW_ANjbhWFSJdXvq4ho",
  authDomain: "gen-lang-client-0791829196.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-promptreadinessc-da6d0ef2-0bc6-48eb-9f8b-0caf78db7986",
  storageBucket: "gen-lang-client-0791829196.firebasestorage.app",
  messagingSenderId: "429587808205",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const googleProvider = new GoogleAuthProvider();

const STAGES = [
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

const SITE_LABELS = {
  sem_site_confirmado: "Sem site confirmado",
  sem_site_identificado: "Sem site identificado",
  fora_do_ar: "Site fora do ar",
  desatualizado: "Site desatualizado",
  possui_site: "Possui site",
  nao_verificado: "Não verificado",
};

const HIGH_SEGMENTS = [
  "Clínicas de estética",
  "Clínicas odontológicas",
  "Consultórios médicos",
  "Escritórios de advocacia",
  "Imobiliárias",
  "Contabilidades",
];

const state = {
  user: null,
  tab: "dashboard",
  leads: [],
  q: "",
  stageFilter: "",
  selectedDraftLeadId: "",
  draftAction: "whatsapp",
};

const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const digits = (v) => String(v ?? "").replace(/\D/g, "");
const clean = (v) => {
  const s = String(v ?? "").trim();
  return s === "" ? null : s;
};
const normalizeDomain = (w) => {
  const c = clean(w);
  if (!c) return null;
  const m = c.toLowerCase().match(/^\s*(?:https?:\/\/)?(?:www\.)?([^/:?#\s]+)/i);
  return m?.[1]?.trim()?.slice(0, 250) || null;
};

function computeScore(l) {
  let s = 0;
  if (l.site_status === "sem_site_confirmado") s += 30;
  else if (l.site_status === "fora_do_ar") s += 25;
  else if (l.site_status === "sem_site_identificado") s += 22;
  else if (l.site_status === "desatualizado") s += 18;
  if (clean(l.whatsapp)) s += 20;
  else if (clean(l.phone)) s += 8;
  if (clean(l.instagram)) s += 10;
  if (clean(l.email)) s += 5;
  const rev = Number(l.reviews_count || 0);
  if (l.has_google_business || rev > 0) s += 10;
  if (rev >= 20) s += 5;
  if (HIGH_SEGMENTS.includes(l.segment)) s += 15;
  else if (l.segment) s += 8;
  return Math.min(200, s);
}

function toast(msg) {
  const root = document.getElementById("toast-root");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function showView(name) {
  document.getElementById("view-landing").classList.toggle("hidden", name !== "landing");
  document.getElementById("view-auth").classList.toggle("hidden", name !== "auth");
  document.getElementById("view-app").classList.toggle("hidden", name !== "app");
}

async function ensureUserDoc(user) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  const email = (user.email || `${user.uid}@users.local`).slice(0, 254);
  const displayName = user.displayName ? user.displayName.slice(0, 160) : null;
  if (!snap.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      email,
      displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, { email, displayName, updatedAt: serverTimestamp() });
  }
}

async function loadLeads() {
  if (!state.user) return;
  const qRef = query(collection(db, "leads"), where("ownerId", "==", state.user.uid));
  const snap = await getDocs(qRef);
  state.leads = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.score || 0) - (a.score || 0));
  if (!state.selectedDraftLeadId && state.leads.length) {
    state.selectedDraftLeadId = state.leads[0].id;
  }
  renderApp();
}

async function createLead(input) {
  const name = clean(input.name)?.slice(0, 200);
  if (!name) throw new Error("Informe o nome da empresa.");
  const cnpj = clean(input.cnpj)?.slice(0, 32) || null;
  const phone = clean(input.phone)?.slice(0, 40) || null;
  const website = clean(input.website)?.slice(0, 250) || null;
  const cnpj_norm = cnpj ? digits(cnpj).slice(0, 32) || null : null;
  const phone_norm = phone ? digits(phone).slice(0, 40) || null : null;
  const domain_norm = normalizeDomain(website);

  for (const l of state.leads) {
    if (cnpj_norm && l.cnpj_norm === cnpj_norm) throw new Error("Já existe uma empresa com este CNPJ.");
    if (phone_norm && l.phone_norm === phone_norm) throw new Error("Já existe uma empresa com este telefone.");
    if (domain_norm && l.domain_norm === domain_norm) throw new Error("Já existe uma empresa com este site.");
  }

  const payload = {
    ownerId: state.user.uid,
    name,
    segment: clean(input.segment)?.slice(0, 100) || null,
    cnpj,
    cnpj_norm,
    country: clean(input.country)?.slice(0, 80) || "Brasil",
    state: clean(input.state)?.slice(0, 10) || null,
    city: clean(input.city)?.slice(0, 120) || null,
    neighborhood: null,
    postal_code: null,
    address: clean(input.address)?.slice(0, 300) || null,
    phone,
    phone_norm,
    whatsapp: clean(input.whatsapp)?.slice(0, 40) || null,
    email: clean(input.email)?.slice(0, 160) || null,
    instagram: clean(input.instagram)?.slice(0, 160) || null,
    facebook: null,
    website,
    domain_norm,
    has_google_business: Boolean(input.has_google_business),
    reviews_count: /^\d+$/.test(String(input.reviews_count || "")) ? Number(input.reviews_count) : null,
    site_status: input.site_status || "nao_verificado",
    site_check_notes: null,
    site_checked_at: null,
    source: input.source || "Cadastro manual",
    source_detail: clean(input.source_detail)?.slice(0, 200) || null,
    stage: "novo",
    assignee: null,
    notes: clean(input.notes)?.slice(0, 2000) || null,
    do_not_contact: false,
    do_not_contact_reason: null,
    contacted_at: null,
    responded_at: null,
    meeting_at: null,
    converted_at: null,
    last_activity_at: null,
  };
  payload.score = computeScore(payload);
  const ref = doc(collection(db, "leads"));
  await setDoc(ref, { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
}

async function moveLeadStage(id, nextStage) {
  const lead = state.leads.find((l) => l.id === id);
  if (!lead || lead.stage === nextStage) return;
  const nowIso = new Date().toISOString();
  const contactedStages = ["primeiro_contato", "aguardando", "respondeu", "reuniao", "proposta", "negociacao", "convertido"];
  const respondedStages = ["respondeu", "reuniao", "proposta", "negociacao", "convertido"];
  const meetingStages = ["reuniao", "proposta", "negociacao", "convertido"];

  await updateDoc(doc(db, "leads", id), {
    stage: nextStage,
    score: lead.score || 0,
    contacted_at: lead.contacted_at || (contactedStages.includes(nextStage) ? nowIso : null),
    responded_at: lead.responded_at || (respondedStages.includes(nextStage) ? nowIso : null),
    meeting_at: lead.meeting_at || (meetingStages.includes(nextStage) ? nowIso : null),
    converted_at: lead.converted_at || (nextStage === "convertido" ? nowIso : null),
    updatedAt: serverTimestamp(),
  });
  await setDoc(doc(collection(db, "lead_activities")), {
    ownerId: state.user.uid,
    lead_id: id,
    kind: "mudanca_etapa",
    content: `${lead.stage}→${nextStage}`,
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, "leads", id), { last_activity_at: nowIso, updatedAt: serverTimestamp() });
  await loadLeads();
  toast("Etapa atualizada.");
}

async function deleteLeadById(id) {
  await deleteDoc(doc(db, "leads", id));
  await loadLeads();
  toast("Empresa excluída.");
}

function sitePill(status) {
  const label = SITE_LABELS[status] || status;
  if (status === "sem_site_confirmado" || status === "sem_site_identificado") return `<span class="pill pill-signal">${esc(label)}</span>`;
  if (status === "possui_site") return `<span class="pill pill-success">${esc(label)}</span>`;
  if (status === "fora_do_ar") return `<span class="pill pill-danger">${esc(label)}</span>`;
  return `<span class="pill">${esc(label)}</span>`;
}

function stageLabel(stage) {
  return STAGES.find((s) => s.value === stage)?.label || stage;
}

function buildTemplateDraft(action, lead) {
  const local = [lead.city, lead.state].filter(Boolean).join("/");
  if (action === "whatsapp") {
    return `Olá! Tudo bem? Vi a ${lead.name}${local ? ` em ${local}` : ""} e notei que vocês ainda não têm um site próprio no ar. Trabalho com criação de sites profissionais e queria mostrar rapidamente como um site ajuda novos clientes a encontrarem vocês no Google. Posso enviar um modelo sem compromisso?`;
  }
  if (action === "instagram") {
    return `Olá, pessoal da ${lead.name}! Acompanhei o perfil de vocês e não encontrei um site próprio da empresa. Trabalho com criação de sites para negócios locais e um site bem estruturado complementa muito bem o Instagram. Posso mandar uma ideia rápida por aqui?`;
  }
  if (action === "email") {
    return `Assunto: Presença digital da ${lead.name}${local ? ` em ${local}` : ""}\n\nOlá,\n\nPesquisei sobre a ${lead.name} e notei oportunidade para fortalecer a presença no Google com um site próprio reunindo serviços, endereço e WhatsApp.\n\nSe fizer sentido, podemos conversar 10 minutos esta semana.`;
  }
  return `Olá! Passando para retomar o contato sobre o site da ${lead.name}. Fico à disposição caso queiram ver um exemplo para o segmento de vocês.`;
}

function renderDashboard() {
  const total = state.leads.length;
  const semSite = state.leads.filter((l) => l.site_status === "sem_site_identificado" || l.site_status === "sem_site_confirmado").length;
  const comWa = state.leads.filter((l) => clean(l.whatsapp)).length;
  const contatados = state.leads.filter((l) => l.contacted_at).length;
  const convertidos = state.leads.filter((l) => l.stage === "convertido").length;
  const altas = state.leads.filter((l) => (l.score || 0) >= 60).length;
  const top = state.leads.filter((l) => !l.contacted_at && !l.do_not_contact && l.stage !== "perdido").slice(0, 6);

  return `
    <div class="page-head">
      <div><h1>Dashboard</h1><p>Números reais da sua base no Firestore.</p></div>
      <div class="page-actions">
        <button type="button" class="btn btn-outline" id="btn-open-new">+ Cadastrar</button>
        <label class="btn btn-primary" style="cursor:pointer;">
          Importar CSV
          <input type="file" id="csv-input" accept=".csv,text/csv" class="hidden" />
        </label>
      </div>
    </div>
    <div class="stats-grid">
      <div class="surface stat-card"><p class="stat-label">Empresas encontradas</p><p class="stat-value tabular">${total}</p></div>
      <div class="surface stat-card"><p class="stat-label">Sem site</p><p class="stat-value tabular text-primary">${semSite}</p></div>
      <div class="surface stat-card"><p class="stat-label">Com WhatsApp</p><p class="stat-value tabular">${comWa}</p></div>
      <div class="surface stat-card"><p class="stat-label">Contatados</p><p class="stat-value tabular">${contatados}</p></div>
      <div class="surface stat-card"><p class="stat-label">Convertidos</p><p class="stat-value tabular text-primary">${convertidos}</p></div>
      <div class="surface stat-card"><p class="stat-label">Oportunidades altas</p><p class="stat-value tabular">${altas}</p></div>
    </div>
    <div class="surface card">
      <h2>Melhores oportunidades ainda não contatadas</h2>
      ${top.length ? `
        <div class="table-wrap" style="margin-top:0.75rem;">
          <table>
            <thead><tr><th>Empresa</th><th>Local</th><th>Situação do site</th><th>Pontuação</th></tr></thead>
            <tbody>
              ${top.map((l) => `<tr><td><strong>${esc(l.name)}</strong></td><td>${esc([l.city, l.state].filter(Boolean).join("/") || "—")}</td><td>${sitePill(l.site_status)}</td><td class="tabular">${l.score || 0}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>` : `<p class="muted" style="margin-top:0.75rem;">Nenhum lead aguardando primeiro contato. Cadastre ou importe um CSV acima.</p>`}
    </div>
  `;
}

function renderLeadsTable(onlySemSite) {
  const term = state.q.trim().toLowerCase();
  const rows = state.leads.filter((l) => {
    if (onlySemSite && l.site_status !== "sem_site_identificado" && l.site_status !== "sem_site_confirmado") return false;
    if (state.stageFilter && l.stage !== state.stageFilter) return false;
    if (term && !l.name.toLowerCase().includes(term) && !(l.cnpj || "").toLowerCase().includes(term)) return false;
    return true;
  });

  return `
    <div class="page-head">
      <div>
        <h1>${onlySemSite ? "Leads sem site" : "Leads encontrados"}</h1>
        <p>${rows.length} empresas listadas.</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-outline" id="btn-export-csv">Exportar CSV</button>
        <button type="button" class="btn btn-primary" id="btn-open-new">+ Cadastrar</button>
      </div>
    </div>
    <div class="toolbar">
      <input type="search" id="search-input" class="input input-grow" placeholder="Buscar por nome ou CNPJ" value="${esc(state.q)}" />
      <select id="stage-filter" class="select">
        <option value="">Todas as etapas</option>
        ${STAGES.map((s) => `<option value="${s.value}" ${state.stageFilter === s.value ? "selected" : ""}>${esc(s.label)}</option>`).join("")}
      </select>
    </div>
    <div class="surface table-wrap">
      <table>
        <thead><tr><th>Empresa</th><th>Local</th><th>WhatsApp</th><th>Site</th><th>Pontuação</th><th>Etapa</th><th></th></tr></thead>
        <tbody>
          ${rows.length ? rows.map((l) => `
            <tr>
              <td><strong>${esc(l.name)}</strong><div class="muted">${esc(l.segment || "Sem segmento")}</div></td>
              <td>${esc([l.city, l.state].filter(Boolean).join("/") || "—")}</td>
              <td>${l.whatsapp ? `<a class="text-primary" target="_blank" rel="noreferrer" href="https://wa.me/55${digits(l.whatsapp)}">${esc(l.whatsapp)}</a>` : "—"}</td>
              <td>${sitePill(l.site_status)}</td>
              <td class="tabular">${l.score || 0}</td>
              <td>
                <select class="select stage-select" data-id="${esc(l.id)}">
                  ${STAGES.map((s) => `<option value="${s.value}" ${l.stage === s.value ? "selected" : ""}>${esc(s.label)}</option>`).join("")}
                </select>
              </td>
              <td><button type="button" class="btn btn-outline btn-sm btn-del" data-id="${esc(l.id)}">Excluir</button></td>
            </tr>`).join("") : `<tr><td colspan="7" class="muted">Nenhuma empresa encontrada.</td></tr>`}
        </tbody>
      </table>
    </div>
  `;
}

function renderCrm() {
  return `
    <div class="page-head"><div><h1>CRM comercial</h1><p>Altere a etapa de cada empresa diretamente nos cartões.</p></div></div>
    <div class="kanban-scroll">
      ${STAGES.map((st) => {
        const items = state.leads.filter((l) => l.stage === st.value);
        return `
          <section class="kanban-col">
            <div class="kanban-col-head"><span>${esc(st.label)}</span><span class="tabular">${items.length}</span></div>
            <div class="kanban-items">
              ${items.map((l) => `
                <article class="surface kanban-card">
                  <h3>${esc(l.name)}</h3>
                  <p class="muted" style="margin:0 0 0.5rem;">${esc([l.segment, l.city].filter(Boolean).join(" · ") || "—")}</p>
                  <div style="margin-bottom:0.5rem;">${sitePill(l.site_status)}</div>
                  <select class="select stage-select" data-id="${esc(l.id)}" style="width:100%;">
                    ${STAGES.map((s) => `<option value="${s.value}" ${l.stage === s.value ? "selected" : ""}>${esc(s.label)}</option>`).join("")}
                  </select>
                </article>`).join("")}
            </div>
          </section>`;
      }).join("")}
    </div>
  `;
}

function renderDrafts() {
  const lead = state.leads.find((l) => l.id === state.selectedDraftLeadId) || state.leads[0];
  const draft = lead ? buildTemplateDraft(state.draftAction, lead) : "";
  const waHref = lead?.whatsapp ? `https://wa.me/55${digits(lead.whatsapp)}?text=${encodeURIComponent(draft)}` : null;

  return `
    <div class="page-head"><div><h1>Modelos de abordagem</h1><p>Rascunhos prontos para copiar usando os dados reais da empresa selecionada.</p></div></div>
    ${!state.leads.length ? `<div class="surface card"><p class="muted">Cadastre ou importe uma empresa primeiro.</p></div>` : `
      <div class="surface card" style="display:grid;gap:1rem;">
        <div class="toolbar" style="margin:0;">
          <select id="draft-lead-select" class="select input-grow">
            ${state.leads.map((l) => `<option value="${esc(l.id)}" ${l.id === lead.id ? "selected" : ""}>${esc(l.name)}</option>`).join("")}
          </select>
          <select id="draft-action-select" class="select">
            <option value="whatsapp" ${state.draftAction === "whatsapp" ? "selected" : ""}>WhatsApp</option>
            <option value="instagram" ${state.draftAction === "instagram" ? "selected" : ""}>Instagram</option>
            <option value="email" ${state.draftAction === "email" ? "selected" : ""}>E-mail</option>
            <option value="followup" ${state.draftAction === "followup" ? "selected" : ""}>Follow-up</option>
          </select>
        </div>
        <textarea id="draft-text" class="textarea" rows="6">${esc(draft)}</textarea>
        <div class="page-actions">
          <button type="button" class="btn btn-primary" id="btn-copy-draft">Copiar texto</button>
          ${waHref ? `<a class="btn btn-outline" target="_blank" rel="noreferrer" href="${waHref}">Abrir no WhatsApp</a>` : ""}
        </div>
      </div>`}
  `;
}

function openNewLeadModal() {
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-backdrop" id="modal-bg">
      <form class="surface modal-box" id="new-lead-form">
        <h2 style="margin:0 0 0.25rem;">Cadastrar empresa</h2>
        <p class="muted" style="margin:0;">Preencha os dados confirmados da empresa.</p>
        <div class="form-grid">
          <div class="field form-full"><label>Nome da empresa *</label><input name="name" class="input" required /></div>
          <div class="field"><label>Segmento</label><input name="segment" class="input" placeholder="Ex.: Clínicas odontológicas" /></div>
          <div class="field"><label>CNPJ</label><input name="cnpj" class="input" /></div>
          <div class="field"><label>Cidade</label><input name="city" class="input" /></div>
          <div class="field"><label>Estado (UF)</label><input name="state" class="input" maxlength="2" /></div>
          <div class="field"><label>WhatsApp</label><input name="whatsapp" class="input" /></div>
          <div class="field"><label>Telefone</label><input name="phone" class="input" /></div>
          <div class="field"><label>E-mail</label><input name="email" type="email" class="input" /></div>
          <div class="field"><label>Site</label><input name="website" class="input" /></div>
          <div class="field form-full"><label>Situação do site</label>
            <select name="site_status" class="select">
              <option value="nao_verificado">Não verificado</option>
              <option value="sem_site_identificado">Sem site identificado</option>
              <option value="sem_site_confirmado">Sem site confirmado</option>
              <option value="desatualizado">Site desatualizado</option>
              <option value="fora_do_ar">Site fora do ar</option>
              <option value="possui_site">Possui site</option>
            </select>
          </div>
        </div>
        <div class="page-actions" style="justify-content:flex-end;">
          <button type="button" class="btn btn-outline" id="btn-close-modal">Cancelar</button>
          <button type="submit" class="btn btn-primary">Salvar</button>
        </div>
      </form>
    </div>
  `;
  document.getElementById("btn-close-modal").onclick = () => { root.innerHTML = ""; };
  document.getElementById("new-lead-form").onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await createLead(Object.fromEntries(fd.entries()));
      root.innerHTML = "";
      await loadLeads();
      toast("Empresa cadastrada.");
    } catch (err) {
      toast(err.message);
    }
  };
}

function renderApp() {
  if (!state.user) return;
  document.querySelectorAll(".nav-item[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === state.tab);
  });
  const content = document.getElementById("app-content");
  if (state.tab === "dashboard") content.innerHTML = renderDashboard();
  else if (state.tab === "leads") content.innerHTML = renderLeadsTable(false);
  else if (state.tab === "sem-site") content.innerHTML = renderLeadsTable(true);
  else if (state.tab === "crm") content.innerHTML = renderCrm();
  else content.innerHTML = renderDrafts();

  document.getElementById("btn-open-new")?.addEventListener("click", openNewLeadModal);
  document.getElementById("search-input")?.addEventListener("input", (e) => { state.q = e.target.value; renderApp(); });
  document.getElementById("stage-filter")?.addEventListener("change", (e) => { state.stageFilter = e.target.value; renderApp(); });
  document.getElementById("draft-lead-select")?.addEventListener("change", (e) => { state.selectedDraftLeadId = e.target.value; renderApp(); });
  document.getElementById("draft-action-select")?.addEventListener("change", (e) => { state.draftAction = e.target.value; renderApp(); });
  document.getElementById("btn-copy-draft")?.addEventListener("click", () => {
    navigator.clipboard.writeText(document.getElementById("draft-text").value).then(() => toast("Texto copiado."));
  });
  document.getElementById("btn-export-csv")?.addEventListener("click", () => {
    const csv = window.Papa.unparse(state.leads.map((l) => ({
      Nome: l.name, Segmento: l.segment || "", Cidade: l.city || "", UF: l.state || "",
      WhatsApp: l.whatsapp || "", Telefone: l.phone || "", Site: l.website || "",
      Situacao: SITE_LABELS[l.site_status] || l.site_status, Etapa: stageLabel(l.stage), Pontuacao: l.score || 0,
    })));
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
  document.getElementById("csv-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = window.Papa.parse(text, { header: true, skipEmptyLines: "greedy" });
    let inserted = 0;
    const batch = writeBatch(db);
    for (const r of parsed.data.slice(0, 400)) {
      const name = clean(r.nome || r.name || r.empresa);
      if (!name) continue;
      const item = {
        ownerId: state.user.uid, name: name.slice(0, 200),
        segment: clean(r.segmento || r.segment)?.slice(0, 100) || null,
        cnpj: clean(r.cnpj)?.slice(0, 32) || null,
        cnpj_norm: clean(r.cnpj) ? digits(r.cnpj).slice(0, 32) || null : null,
        country: "Brasil", state: clean(r.estado || r.uf || r.state)?.slice(0, 10) || null,
        city: clean(r.cidade || r.city)?.slice(0, 120) || null,
        phone: clean(r.telefone || r.phone)?.slice(0, 40) || null,
        phone_norm: clean(r.telefone || r.phone) ? digits(r.telefone || r.phone).slice(0, 40) || null : null,
        whatsapp: clean(r.whatsapp)?.slice(0, 40) || null,
        email: clean(r.email)?.slice(0, 160) || null,
        instagram: clean(r.instagram)?.slice(0, 160) || null,
        website: clean(r.site || r.website)?.slice(0, 250) || null,
        domain_norm: normalizeDomain(r.site || r.website),
        has_google_business: false, reviews_count: null, site_status: "nao_verificado",
        source: "Importação CSV", source_detail: file.name.slice(0, 200), stage: "novo",
        do_not_contact: false, score: 0,
      };
      item.score = computeScore(item);
      batch.set(doc(collection(db, "leads")), { ...item, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      inserted++;
    }
    await batch.commit();
    await loadLeads();
    toast(`${inserted} empresas importadas.`);
  });
  content.querySelectorAll(".stage-select").forEach((sel) => {
    sel.addEventListener("change", (e) => moveLeadStage(sel.dataset.id, e.target.value));
  });
  content.querySelectorAll(".btn-del").forEach((btn) => {
    btn.addEventListener("click", () => deleteLeadById(btn.dataset.id));
  });
}

function handleHash() {
  const h = location.hash.replace(/^#/, "") || "home";
  if (h === "home") return showView("landing");
  if (h === "auth") return state.user ? (location.hash = "#dashboard") : showView("auth");
  if (!state.user) return (location.hash = "#auth");
  if (["dashboard", "leads", "sem-site", "crm", "modelos"].includes(h)) state.tab = h;
  showView("app");
  renderApp();
}

document.getElementById("landing-nav-btn").onclick = () => { location.hash = state.user ? "#dashboard" : "#auth"; };
document.getElementById("landing-cta-btn").onclick = () => { location.hash = state.user ? "#dashboard" : "#auth"; };
document.getElementById("mobile-menu-btn").onclick = () => document.getElementById("app-sidebar").classList.toggle("open");
document.querySelectorAll(".nav-item[data-tab]").forEach((btn) => {
  btn.onclick = () => {
    document.getElementById("app-sidebar").classList.remove("open");
    location.hash = `#${btn.dataset.tab}`;
  };
});
document.getElementById("google-signin-btn").onclick = async () => {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    await ensureUserDoc(cred.user);
    location.hash = "#dashboard";
  } catch {
    toast("Não foi possível entrar com Google. Verifique os domínios autorizados no Firebase.");
  }
};
document.getElementById("signout-btn").onclick = async () => {
  await signOut(auth);
  state.leads = [];
  location.hash = "#auth";
};

window.addEventListener("hashchange", handleHash);
onAuthStateChanged(auth, async (user) => {
  state.user = user;
  document.getElementById("landing-nav-btn").textContent = user ? "Abrir painel" : "Entrar";
  document.getElementById("landing-cta-btn").querySelector("span").textContent = user ? "Ir para o painel" : "Começar agora";
  document.getElementById("user-email").textContent = user?.email || "";
  if (user) {
    try { await ensureUserDoc(user); } catch {}
    await loadLeads();
  }
  handleHash();
});
