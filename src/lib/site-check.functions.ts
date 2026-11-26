import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { verifyFirebaseIdToken } from "@/lib/firebase-auth.server";
import { runSiteCheck } from "./site-check";

const leadSnapshotSchema = z.object({
  website: z.string().nullable(),
  instagram: z.string().nullable().optional(),
  facebook: z.string().nullable().optional(),
  has_google_business: z.boolean().nullable().optional(),
  site_status: z.string().optional(),
});

export const checkLeadWebsite = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z
      .object({
        leadId: z
          .string()
          .min(1)
          .max(128)
          .regex(/^[a-zA-Z0-9_-]+$/),
        idToken: z.string().min(1),
        lead: leadSnapshotSchema,
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const user = await verifyFirebaseIdToken(data.idToken);
    if (!user) throw new Error("Faça login novamente.");

    const result = await runSiteCheck({
      website: data.lead.website,
      instagram: data.lead.instagram ?? null,
      facebook: data.lead.facebook ?? null,
      has_google_business: data.lead.has_google_business ?? null,
    });

    // A manual "confirmed without site" stays confirmed while there is still no own site.
    const status =
      data.lead.site_status === "sem_site_confirmado" && result.status === "sem_site_identificado"
        ? "sem_site_confirmado"
        : result.status;
    const checkedAt = new Date().toISOString();
    const notes = `${result.notes.join(" ")} Fonte: verificação automática do endereço.`;

    return { status, notes, checkedAt };
  });
