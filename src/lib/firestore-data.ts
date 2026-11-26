import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "@/lib/firebase";
import {
  clean,
  digits,
  type Lead,
  type LeadActivity,
  type LeadInsert,
  type LeadStage,
  type LeadTask,
  type LeadUpdate,
  type SiteStatus,
  type UserSettings,
} from "@/lib/leads";
import type { LeadFilters, LeadStats } from "@/lib/queries";
import { explainScore } from "@/lib/score";

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Usuário não autenticado. Faça login novamente.");
  return uid;
}

function trunc(v: string | null | undefined, max: number): string | null {
  const c = clean(v);
  return c ? c.slice(0, max) : null;
}

function toIso(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "object" && val !== null && "toDate" in val && typeof (val as { toDate: () => Date }).toDate === "function") {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === "string") return val;
  return null;
}

export function normalizeDomain(website: string | null | undefined): string | null {
  const c = clean(website);
  if (!c) return null;
  const m = c.toLowerCase().match(/^\s*(?:https?:\/\/)?(?:www\.)?([^/:?#\s]+)/i);
  const host = m?.[1]?.trim();
  return host ? host.slice(0, 250) : null;
}

function docToLead(id: string, data: DocumentData): Lead {
  const nowIso = new Date().toISOString();
  return {
    id,
    owner_id: String(data["ownerId"] ?? ""),
    name: String(data["name"] ?? ""),
    segment: (data["segment"] as string | null | undefined) ?? null,
    cnpj: (data["cnpj"] as string | null | undefined) ?? null,
    cnpj_norm: (data["cnpj_norm"] as string | null | undefined) ?? null,
    country: String(data["country"] ?? "Brasil"),
    state: (data["state"] as string | null | undefined) ?? null,
    city: (data["city"] as string | null | undefined) ?? null,
    neighborhood: (data["neighborhood"] as string | null | undefined) ?? null,
    postal_code: (data["postal_code"] as string | null | undefined) ?? null,
    address: (data["address"] as string | null | undefined) ?? null,
    phone: (data["phone"] as string | null | undefined) ?? null,
    phone_norm: (data["phone_norm"] as string | null | undefined) ?? null,
    whatsapp: (data["whatsapp"] as string | null | undefined) ?? null,
    email: (data["email"] as string | null | undefined) ?? null,
    instagram: (data["instagram"] as string | null | undefined) ?? null,
    facebook: (data["facebook"] as string | null | undefined) ?? null,
    website: (data["website"] as string | null | undefined) ?? null,
    domain_norm: (data["domain_norm"] as string | null | undefined) ?? null,
    has_google_business: Boolean(data["has_google_business"]),
    reviews_count: typeof data["reviews_count"] === "number" ? data["reviews_count"] : null,
    site_status: (data["site_status"] as SiteStatus | undefined) ?? "nao_verificado",
    site_check_notes: (data["site_check_notes"] as string | null | undefined) ?? null,
    site_checked_at: (data["site_checked_at"] as string | null | undefined) ?? null,
    source: String(data["source"] ?? "Cadastro manual"),
    source_detail: (data["source_detail"] as string | null | undefined) ?? null,
    stage: (data["stage"] as LeadStage | undefined) ?? "novo",
    assignee: (data["assignee"] as string | null | undefined) ?? null,
    notes: (data["notes"] as string | null | undefined) ?? null,
    do_not_contact: Boolean(data["do_not_contact"]),
    do_not_contact_reason: (data["do_not_contact_reason"] as string | null | undefined) ?? null,
    score: typeof data["score"] === "number" ? data["score"] : 0,
    contacted_at: (data["contacted_at"] as string | null | undefined) ?? null,
    responded_at: (data["responded_at"] as string | null | undefined) ?? null,
    meeting_at: (data["meeting_at"] as string | null | undefined) ?? null,
    converted_at: (data["converted_at"] as string | null | undefined) ?? null,
    last_activity_at: (data["last_activity_at"] as string | null | undefined) ?? null,
    created_at: toIso(data["createdAt"]) ?? nowIso,
    updated_at: toIso(data["updatedAt"]) ?? nowIso,
  };
}

function docToActivity(id: string, data: DocumentData): LeadActivity {
  return {
    id,
    owner_id: String(data["ownerId"] ?? ""),
    lead_id: String(data["lead_id"] ?? ""),
    kind: String(data["kind"] ?? "nota"),
    content: String(data["content"] ?? ""),
    created_at: toIso(data["createdAt"]) ?? new Date().toISOString(),
  };
}

function docToTask(id: string, data: DocumentData): LeadTask {
  return {
    id,
    owner_id: String(data["ownerId"] ?? ""),
    lead_id: String(data["lead_id"] ?? ""),
    title: String(data["title"] ?? ""),
    due_date: (data["due_date"] as string | null | undefined) ?? null,
    done: Boolean(data["done"]),
    created_at: toIso(data["createdAt"]) ?? new Date().toISOString(),
  };
}

export async function listAllOwnerLeads(): Promise<Lead[]> {
  const uid = requireUid();
  try {
    const q = query(collection(db, "leads"), where("ownerId", "==", uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToLead(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "leads");
  }
}

export async function fetchLeadById(id: string): Promise<Lead | null> {
  const uid = requireUid();
  const path = `leads/${id}`;
  try {
    const snap = await getDoc(doc(db, "leads", id));
    if (!snap.exists()) return null;
    const lead = docToLead(snap.id, snap.data());
    if (lead.owner_id !== uid) return null;
    return lead;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function filterAndSortLeads(rows: Lead[], f: LeadFilters): Lead[] {
  const qTerm = f.q.trim().toLowerCase();
  const countryTerm = f.country.trim().toLowerCase();
  const cityTerm = f.city.trim().toLowerCase();
  const neighTerm = f.neighborhood.trim().toLowerCase();
  const cepPrefix = f.postal_code.replace(/\D/g, "").slice(0, 8);

  const filtered = rows.filter((l) => {
    if (qTerm) {
      const matchName = l.name.toLowerCase().includes(qTerm);
      const matchCnpj = (l.cnpj ?? "").toLowerCase().includes(qTerm);
      if (!matchName && !matchCnpj) return false;
    }
    if (countryTerm && !l.country.toLowerCase().includes(countryTerm)) return false;
    if (f.state && l.state !== f.state) return false;
    if (cityTerm && !(l.city ?? "").toLowerCase().includes(cityTerm)) return false;
    if (neighTerm && !(l.neighborhood ?? "").toLowerCase().includes(neighTerm)) return false;
    if (cepPrefix) {
      const leadCep = (l.postal_code ?? "").replace(/\D/g, "");
      if (!leadCep.startsWith(cepPrefix)) return false;
    }
    if (f.segments.length && (!l.segment || !f.segments.includes(l.segment))) return false;
    if (f.site.length && !f.site.includes(l.site_status)) return false;
    if (f.stage && l.stage !== f.stage) return false;

    for (const p of f.presence) {
      if (p === "google_business" && !l.has_google_business) return false;
      if (p === "so_instagram" && (!l.instagram || l.website !== null || l.facebook !== null)) return false;
      if (p === "so_facebook" && (!l.facebook || l.website !== null || l.instagram !== null)) return false;
    }
    for (const c of f.contact) {
      if (!l[c]) return false;
    }
    return true;
  });

  const dirMul = f.dir === "asc" ? 1 : -1;
  filtered.sort((a, b) => {
    const va = a[f.sort];
    const vb = b[f.sort];
    if (va === vb) {
      return b.created_at.localeCompare(a.created_at);
    }
    if (va === null || va === undefined) return 1;
    if (vb === null || vb === undefined) return -1;
    if (typeof va === "number" && typeof vb === "number") {
      return (va - vb) * dirMul;
    }
    return String(va).localeCompare(String(vb), "pt-BR") * dirMul;
  });

  return filtered;
}

export async function fetchLeadsFromFirestore(f: LeadFilters): Promise<{ rows: Lead[]; count: number }> {
  const all = await listAllOwnerLeads();
  const sorted = filterAndSortLeads(all, f);
  const from = f.page * f.pageSize;
  return {
    rows: sorted.slice(from, from + f.pageSize),
    count: sorted.length,
  };
}

export async function fetchAllLeadsFromFirestore(f: LeadFilters): Promise<Lead[]> {
  const all = await listAllOwnerLeads();
  return filterAndSortLeads(all, f);
}

export async function fetchTopUncontactedLeads(limitCount = 6): Promise<Lead[]> {
  const all = await listAllOwnerLeads();
  return all
    .filter((l) => l.contacted_at === null && !l.do_not_contact && l.stage !== "perdido")
    .sort((a, b) => b.score - a.score)
    .slice(0, limitCount);
}

export async function fetchCrmLeads(): Promise<
  Pick<Lead, "id" | "name" | "segment" | "city" | "state" | "stage" | "score" | "site_status" | "whatsapp" | "do_not_contact">[]
> {
  const all = await listAllOwnerLeads();
  return all
    .sort((a, b) => b.score - a.score)
    .slice(0, 1000)
    .map((l) => ({
      id: l.id,
      name: l.name,
      segment: l.segment,
      city: l.city,
      state: l.state,
      stage: l.stage,
      score: l.score,
      site_status: l.site_status,
      whatsapp: l.whatsapp,
      do_not_contact: l.do_not_contact,
    }));
}

export async function fetchAssistantLeads(term: string): Promise<Lead[]> {
  const all = await listAllOwnerLeads();
  const q = term.trim().toLowerCase();
  return all
    .filter((l) => !q || l.name.toLowerCase().includes(q))
    .sort((a, b) => b.score - a.score)
    .slice(0, 30);
}

function buildLeadPayload(input: LeadInsert, ownerId: string) {
  const name = trunc(input.name, 200);
  if (!name) throw new Error("Informe o nome da empresa.");
  const cnpj = trunc(input.cnpj, 32);
  const phone = trunc(input.phone, 40);
  const website = trunc(input.website, 250);
  const cnpj_norm = cnpj ? (digits(cnpj).slice(0, 32) || null) : null;
  const phone_norm = phone ? (digits(phone).slice(0, 40) || null) : null;
  const domain_norm = normalizeDomain(website);
  const reviews_count =
    typeof input.reviews_count === "number" && Number.isFinite(input.reviews_count) && input.reviews_count >= 0
      ? Math.min(10000000, Math.round(input.reviews_count))
      : null;

  const site_status: SiteStatus = input.site_status ?? "nao_verificado";
  const stage: LeadStage = input.stage ?? "novo";
  const has_google_business = Boolean(input.has_google_business);
  const whatsapp = trunc(input.whatsapp, 40);
  const instagram = trunc(input.instagram, 160);
  const email = trunc(input.email, 160);
  const segment = trunc(input.segment, 100);

  const score = Math.min(
    200,
    explainScore({
      site_status,
      whatsapp,
      phone,
      instagram,
      email,
      has_google_business,
      reviews_count,
      segment,
    }).score,
  );

  return {
    ownerId,
    name,
    segment,
    cnpj,
    cnpj_norm,
    country: trunc(input.country, 80) ?? "Brasil",
    state: trunc(input.state, 10),
    city: trunc(input.city, 120),
    neighborhood: trunc(input.neighborhood, 120),
    postal_code: trunc(input.postal_code, 20),
    address: trunc(input.address, 300),
    phone,
    phone_norm,
    whatsapp,
    email,
    instagram,
    facebook: trunc(input.facebook, 200),
    website,
    domain_norm,
    has_google_business,
    reviews_count,
    site_status,
    site_check_notes: trunc(input.site_check_notes, 1000),
    site_checked_at: trunc(input.site_checked_at, 64),
    source: trunc(input.source, 100) ?? "Cadastro manual",
    source_detail: trunc(input.source_detail, 200),
    stage,
    assignee: trunc(input.assignee, 120),
    notes: trunc(input.notes, 2000),
    do_not_contact: Boolean(input.do_not_contact),
    do_not_contact_reason: trunc(input.do_not_contact_reason, 500),
    score,
    contacted_at: trunc(input.contacted_at, 64),
    responded_at: trunc(input.responded_at, 64),
    meeting_at: trunc(input.meeting_at, 64),
    converted_at: trunc(input.converted_at, 64),
    last_activity_at: trunc(input.last_activity_at, 64),
  };
}

function checkDuplicateError(
  existingLeads: Lead[],
  candidate: { cnpj_norm: string | null; phone_norm: string | null; domain_norm: string | null },
  excludeId?: string,
): string | null {
  for (const l of existingLeads) {
    if (excludeId && l.id === excludeId) continue;
    if (candidate.cnpj_norm && l.cnpj_norm === candidate.cnpj_norm) return "leads_unique_cnpj";
    if (candidate.phone_norm && l.phone_norm === candidate.phone_norm) return "leads_unique_phone";
    if (candidate.domain_norm && l.domain_norm === candidate.domain_norm) return "leads_unique_domain";
  }
  return null;
}

export async function createLead(input: LeadInsert): Promise<{ id: string }> {
  const uid = requireUid();
  const payload = buildLeadPayload(input, uid);
  const existing = await listAllOwnerLeads();
  const dup = checkDuplicateError(existing, payload);
  if (dup) throw new Error(dup);

  const ref = doc(collection(db, "leads"));
  const path = `leads/${ref.id}`;
  try {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id: ref.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

const STAGE_CONTACTED: LeadStage[] = [
  "primeiro_contato",
  "aguardando",
  "respondeu",
  "reuniao",
  "proposta",
  "negociacao",
  "convertido",
];
const STAGE_RESPONDED: LeadStage[] = ["respondeu", "reuniao", "proposta", "negociacao", "convertido"];
const STAGE_MEETING: LeadStage[] = ["reuniao", "proposta", "negociacao", "convertido"];

export async function updateLead(id: string, patch: LeadUpdate): Promise<{ id: string }> {
  const uid = requireUid();
  const path = `leads/${id}`;
  const existing = await fetchLeadById(id);
  if (!existing) throw new Error("Empresa não encontrada.");

  // Branch 4: Do not contact
  if ("do_not_contact" in patch) {
    try {
      await updateDoc(doc(db, "leads", id), {
        do_not_contact: Boolean(patch.do_not_contact),
        do_not_contact_reason: patch.do_not_contact
          ? trunc(patch.do_not_contact_reason, 500)
          : null,
        updatedAt: serverTimestamp(),
      });
      return { id };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  // Branch 3: Site check
  if ("site_status" in patch && patch.site_status !== undefined) {
    const newScore = Math.min(
      200,
      explainScore({
        site_status: patch.site_status,
        whatsapp: existing.whatsapp,
        phone: existing.phone,
        instagram: existing.instagram,
        email: existing.email,
        has_google_business: existing.has_google_business,
        reviews_count: existing.reviews_count,
        segment: existing.segment,
      }).score,
    );
    try {
      await updateDoc(doc(db, "leads", id), {
        site_status: patch.site_status,
        site_check_notes:
          patch.site_check_notes !== undefined
            ? trunc(patch.site_check_notes, 1000)
            : existing.site_check_notes,
        site_checked_at:
          patch.site_checked_at !== undefined
            ? trunc(patch.site_checked_at, 64)
            : existing.site_checked_at,
        score: newScore,
        updatedAt: serverTimestamp(),
      });
      return { id };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  // Branch 2: Stage transition
  if ("stage" in patch && patch.stage !== undefined && Object.keys(patch).length <= 2) {
    const nextStage = patch.stage;
    const nowIso = new Date().toISOString();
    const contacted_at =
      existing.contacted_at ?? (STAGE_CONTACTED.includes(nextStage) ? nowIso : null);
    const responded_at =
      existing.responded_at ?? (STAGE_RESPONDED.includes(nextStage) ? nowIso : null);
    const meeting_at =
      existing.meeting_at ?? (STAGE_MEETING.includes(nextStage) ? nowIso : null);
    const converted_at =
      existing.converted_at ?? (nextStage === "convertido" ? nowIso : null);

    try {
      await updateDoc(doc(db, "leads", id), {
        stage: nextStage,
        score: existing.score,
        contacted_at,
        responded_at,
        meeting_at,
        converted_at,
        updatedAt: serverTimestamp(),
      });

      if (nextStage !== existing.stage) {
        const actRef = doc(collection(db, "lead_activities"));
        await setDoc(actRef, {
          ownerId: uid,
          lead_id: id,
          kind: "mudanca_etapa",
          content: `${existing.stage}→${nextStage}`,
          createdAt: serverTimestamp(),
        });
        await updateDoc(doc(db, "leads", id), {
          last_activity_at: nowIso,
          updatedAt: serverTimestamp(),
        });
      }
      return { id };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  // Branch 1: Lead edit form fields
  const merged = buildLeadPayload({ ...existing, ...patch }, uid);
  const all = await listAllOwnerLeads();
  const dup = checkDuplicateError(all, merged, id);
  if (dup) throw new Error(dup);

  try {
    await updateDoc(doc(db, "leads", id), {
      name: merged.name,
      segment: merged.segment,
      cnpj: merged.cnpj,
      cnpj_norm: merged.cnpj_norm,
      country: merged.country,
      state: merged.state,
      city: merged.city,
      neighborhood: merged.neighborhood,
      postal_code: merged.postal_code,
      address: merged.address,
      phone: merged.phone,
      phone_norm: merged.phone_norm,
      whatsapp: merged.whatsapp,
      email: merged.email,
      instagram: merged.instagram,
      facebook: merged.facebook,
      website: merged.website,
      domain_norm: merged.domain_norm,
      has_google_business: merged.has_google_business,
      reviews_count: merged.reviews_count,
      assignee: merged.assignee,
      notes: merged.notes,
      source_detail: merged.source_detail,
      score: merged.score,
      updatedAt: serverTimestamp(),
    });
    return { id };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function bulkUpdateLeadStage(ids: string[], stage: LeadStage): Promise<void> {
  await Promise.all(ids.map((id) => updateLead(id, { stage })));
}

export async function deleteLeads(ids: string[]): Promise<void> {
  const uid = requireUid();
  if (!ids.length) return;
  const idSet = new Set(ids);

  try {
    const [actSnap, taskSnap] = await Promise.all([
      getDocs(query(collection(db, "lead_activities"), where("ownerId", "==", uid))),
      getDocs(query(collection(db, "lead_tasks"), where("ownerId", "==", uid))),
    ]);

    const refsToDelete = [
      ...ids.map((id) => doc(db, "leads", id)),
      ...actSnap.docs.filter((d) => idSet.has(String(d.data()["lead_id"] ?? ""))).map((d) => d.ref),
      ...taskSnap.docs.filter((d) => idSet.has(String(d.data()["lead_id"] ?? ""))).map((d) => d.ref),
    ];

    for (let i = 0; i < refsToDelete.length; i += 450) {
      const batch = writeBatch(db);
      for (const ref of refsToDelete.slice(i, i + 450)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, "leads");
  }
}

export async function importLeadsToFirestore(
  rows: Record<string, string>[],
): Promise<{ inserted: number; duplicates: number; invalid: number }> {
  const uid = requireUid();
  const existing = await listAllOwnerLeads();
  const seenCnpj = new Set(existing.map((l) => l.cnpj_norm).filter((x): x is string => Boolean(x)));
  const seenPhone = new Set(existing.map((l) => l.phone_norm).filter((x): x is string => Boolean(x)));
  const seenDomain = new Set(existing.map((l) => l.domain_norm).filter((x): x is string => Boolean(x)));

  let inserted = 0;
  let duplicates = 0;
  let invalid = 0;

  const toInsert: ReturnType<typeof buildLeadPayload>[] = [];

  for (const r of rows) {
    if (!clean(r["name"])) {
      invalid++;
      continue;
    }
    const reviewsNum =
      r["reviews_count"] && /^\d+$/.test(r["reviews_count"].trim())
        ? Number(r["reviews_count"].trim())
        : null;
    const payload = buildLeadPayload(
      {
        name: r["name"] ?? "",
        segment: r["segment"] ?? null,
        cnpj: r["cnpj"] ?? null,
        country: r["country"] ?? "Brasil",
        state: r["state"] ?? null,
        city: r["city"] ?? null,
        neighborhood: r["neighborhood"] ?? null,
        postal_code: r["postal_code"] ?? null,
        address: r["address"] ?? null,
        phone: r["phone"] ?? null,
        whatsapp: r["whatsapp"] ?? null,
        email: r["email"] ?? null,
        instagram: r["instagram"] ?? null,
        facebook: r["facebook"] ?? null,
        website: r["website"] ?? null,
        has_google_business: r["has_google_business"] === "true",
        reviews_count: reviewsNum,
        source: r["source"] ?? "Importação CSV",
        source_detail: r["source_detail"] ?? null,
        notes: r["notes"] ?? null,
      },
      uid,
    );

    const isDup =
      (payload.cnpj_norm && seenCnpj.has(payload.cnpj_norm)) ||
      (payload.phone_norm && seenPhone.has(payload.phone_norm)) ||
      (payload.domain_norm && seenDomain.has(payload.domain_norm));

    if (isDup) {
      duplicates++;
      continue;
    }

    if (payload.cnpj_norm) seenCnpj.add(payload.cnpj_norm);
    if (payload.phone_norm) seenPhone.add(payload.phone_norm);
    if (payload.domain_norm) seenDomain.add(payload.domain_norm);

    toInsert.push(payload);
  }

  try {
    for (let i = 0; i < toInsert.length; i += 400) {
      const batch = writeBatch(db);
      for (const item of toInsert.slice(i, i + 400)) {
        const ref = doc(collection(db, "leads"));
        batch.set(ref, {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      inserted += toInsert.slice(i, i + 400).length;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, "leads");
  }

  return { inserted, duplicates, invalid };
}

export async function fetchActivities(leadId: string): Promise<LeadActivity[]> {
  const uid = requireUid();
  try {
    const q = query(collection(db, "lead_activities"), where("ownerId", "==", uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToActivity(d.id, d.data()))
      .filter((a) => a.lead_id === leadId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 200);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "lead_activities");
  }
}

export async function createActivity(leadId: string, kind: string, content: string): Promise<void> {
  const uid = requireUid();
  const trimmed = trunc(content, 4000);
  if (!trimmed) throw new Error("Escreva o conteúdo da atividade.");
  const ref = doc(collection(db, "lead_activities"));
  try {
    await setDoc(ref, {
      ownerId: uid,
      lead_id: leadId,
      kind,
      content: trimmed,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, "leads", leadId), {
      last_activity_at: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lead_activities/${ref.id}`);
  }
}

export async function fetchTasks(leadId: string): Promise<LeadTask[]> {
  const uid = requireUid();
  try {
    const q = query(collection(db, "lead_tasks"), where("ownerId", "==", uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToTask(d.id, d.data()))
      .filter((t) => t.lead_id === leadId)
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        if (!a.due_date && !b.due_date) return b.created_at.localeCompare(a.created_at);
        if (!a.due_date) return 1;
        if (!b.due_date) return -1;
        return a.due_date.localeCompare(b.due_date);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "lead_tasks");
  }
}

export async function fetchUpcomingTasks(limitCount = 6): Promise<(LeadTask & { leads: { name: string } | null })[]> {
  const uid = requireUid();
  try {
    const [tasksSnap, allLeads] = await Promise.all([
      getDocs(query(collection(db, "lead_tasks"), where("ownerId", "==", uid))),
      listAllOwnerLeads(),
    ]);
    const leadMap = new Map(allLeads.map((l) => [l.id, l.name]));
    return tasksSnap.docs
      .map((d) => docToTask(d.id, d.data()))
      .filter((t) => !t.done)
      .sort((a, b) => {
        if (!a.due_date && !b.due_date) return b.created_at.localeCompare(a.created_at);
        if (!a.due_date) return 1;
        if (!b.due_date) return -1;
        return a.due_date.localeCompare(b.due_date);
      })
      .slice(0, limitCount)
      .map((t) => ({
        ...t,
        leads: leadMap.has(t.lead_id) ? { name: leadMap.get(t.lead_id)! } : null,
      }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, "lead_tasks");
  }
}

export async function createTask(leadId: string, title: string, dueDate: string | null): Promise<void> {
  const uid = requireUid();
  const cleanTitle = trunc(title, 300);
  if (!cleanTitle) throw new Error("Informe o título da tarefa.");
  const ref = doc(collection(db, "lead_tasks"));
  try {
    await setDoc(ref, {
      ownerId: uid,
      lead_id: leadId,
      title: cleanTitle,
      due_date: trunc(dueDate, 32),
      done: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lead_tasks/${ref.id}`);
  }
}

export async function toggleTask(id: string, done: boolean): Promise<void> {
  const path = `lead_tasks/${id}`;
  try {
    await updateDoc(doc(db, "lead_tasks", id), {
      done,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(id: string): Promise<void> {
  const path = `lead_tasks/${id}`;
  try {
    await deleteDoc(doc(db, "lead_tasks", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserSettings(): Promise<UserSettings | null> {
  const uid = requireUid();
  const path = `user_settings/${uid}`;
  try {
    const snap = await getDoc(doc(db, "user_settings", uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      owner_id: String(d["ownerId"] ?? uid),
      sender_name: (d["sender_name"] as string | null | undefined) ?? null,
      company_name: (d["company_name"] as string | null | undefined) ?? null,
      offer_description: (d["offer_description"] as string | null | undefined) ?? null,
      signature: (d["signature"] as string | null | undefined) ?? null,
      updated_at: toIso(d["updatedAt"]) ?? new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function weekStartIso(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay();
  const diff = (day + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - diff);
  return d.toISOString().slice(0, 10);
}

export async function computeLeadStats(): Promise<LeadStats> {
  const leads = await listAllOwnerLeads();
  const by_stage: Partial<Record<LeadStage, number>> = {};
  const by_site: Partial<Record<SiteStatus, number>> = {};
  const segMap = new Map<string, { total: number; sem_site: number }>();
  const cityMap = new Map<string, number>();

  let sem_site = 0;
  let com_site = 0;
  let desatualizado = 0;
  let nao_verificado = 0;
  let com_whatsapp = 0;
  let com_telefone = 0;
  let nao_contatados = 0;
  let contatados = 0;
  let responderam = 0;
  let reunioes = 0;
  let convertidos = 0;
  let oportunidade_alta = 0;

  for (const l of leads) {
    by_stage[l.stage] = (by_stage[l.stage] ?? 0) + 1;
    by_site[l.site_status] = (by_site[l.site_status] ?? 0) + 1;

    const isSemSite = l.site_status === "sem_site_identificado" || l.site_status === "sem_site_confirmado";
    if (isSemSite) sem_site++;
    if (l.site_status === "possui_site") com_site++;
    if (l.site_status === "desatualizado" || l.site_status === "fora_do_ar") desatualizado++;
    if (l.site_status === "nao_verificado") nao_verificado++;
    if (clean(l.whatsapp)) com_whatsapp++;
    if (clean(l.phone)) com_telefone++;
    if (!l.contacted_at && l.stage !== "perdido" && !l.do_not_contact) nao_contatados++;
    if (l.contacted_at) contatados++;
    if (l.responded_at) responderam++;
    if (l.meeting_at) reunioes++;
    if (l.stage === "convertido") convertidos++;
    if (l.score >= 60) oportunidade_alta++;

    const segLabel = l.segment ?? "Sem segmento";
    const segCur = segMap.get(segLabel) ?? { total: 0, sem_site: 0 };
    segCur.total++;
    if (isSemSite) segCur.sem_site++;
    segMap.set(segLabel, segCur);

    const cityLabel = l.city ? `${l.city}${l.state ? `/${l.state}` : ""}` : "Sem cidade";
    cityMap.set(cityLabel, (cityMap.get(cityLabel) ?? 0) + 1);
  }

  const by_segment = [...segMap.entries()]
    .map(([label, v]) => ({ label, total: v.total, sem_site: v.sem_site }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 12);

  const by_city = [...cityMap.entries()]
    .map(([label, total]) => ({ label, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  const now = new Date();
  const currentWeekStart = new Date(`${weekStartIso(now)}T00:00:00Z`);
  const weekBuckets: { week: string; novos: number; contatos: number; convertidos: number }[] = [];
  const weekIndex = new Map<string, number>();

  for (let i = 7; i >= 0; i--) {
    const d = new Date(currentWeekStart);
    d.setUTCDate(d.getUTCDate() - i * 7);
    const key = d.toISOString().slice(0, 10);
    weekIndex.set(key, weekBuckets.length);
    weekBuckets.push({ week: key, novos: 0, contatos: 0, convertidos: 0 });
  }

  for (const l of leads) {
    const createdWk = weekStartIso(new Date(l.created_at));
    const idxC = weekIndex.get(createdWk);
    if (idxC !== undefined) weekBuckets[idxC]!.novos++;

    if (l.contacted_at) {
      const idxCt = weekIndex.get(weekStartIso(new Date(l.contacted_at)));
      if (idxCt !== undefined) weekBuckets[idxCt]!.contatos++;
    }
    if (l.converted_at) {
      const idxCv = weekIndex.get(weekStartIso(new Date(l.converted_at)));
      if (idxCv !== undefined) weekBuckets[idxCv]!.convertidos++;
    }
  }

  return {
    total: leads.length,
    sem_site,
    com_site,
    desatualizado,
    nao_verificado,
    com_whatsapp,
    com_telefone,
    nao_contatados,
    contatados,
    responderam,
    reunioes,
    convertidos,
    oportunidade_alta,
    by_stage,
    by_site,
    by_segment,
    by_city,
    weekly: weekBuckets,
  };
}
