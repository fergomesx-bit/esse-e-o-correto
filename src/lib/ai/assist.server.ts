import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { verifyFirebaseIdToken } from "@/lib/firebase-auth.server";
import type { Lead, LeadActivity, UserSettings } from "../leads";
import { AI_ACTIONS, MESSAGE_ACTIONS, SYSTEM_PROMPT, buildPrompt, describeHistory, type AiAction } from "./prompts";

const MODEL = "gemini-4-hydrogen";

const activitySnapshotSchema = z.object({
  kind: z.string(),
  content: z.string(),
  created_at: z.string(),
});

const settingsSnapshotSchema = z
  .object({
    owner_id: z.string().optional(),
    sender_name: z.string().nullable().optional(),
    company_name: z.string().nullable().optional(),
    offer_description: z.string().nullable().optional(),
    signature: z.string().nullable().optional(),
    updated_at: z.string().optional(),
  })
  .nullable()
  .optional();

const bodySchema = z.object({
  leadId: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/),
  action: z.enum(AI_ACTIONS.map((a) => a.value) as [AiAction, ...AiAction[]]),
  extra: z.string().max(500).optional(),
  lead: z.record(z.unknown()),
  activities: z.array(activitySnapshotSchema).max(30).optional(),
  settings: settingsSnapshotSchema,
});

function json(status: number, error: string) {
  return Response.json({ error }, { status });
}

function friendlyGeminiError(err: unknown): string {
  const status = (err as { status?: number; statusCode?: number })?.status ?? (err as { statusCode?: number })?.statusCode;
  const msg = err instanceof Error ? err.message : String(err);
  if (status === 401 || status === 403 || msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY_INVALID")) {
    return "Chave da API Gemini inválida ou sem permissão no servidor.";
  }
  if (status === 429 || msg.includes("RESOURCE_EXHAUSTED")) {
    return "Muitas solicitações seguidas ou limite de cota atingido. Aguarde um minuto e tente de novo.";
  }
  if (status === 404 || msg.includes("NOT_FOUND")) {
    return "Modelo de IA indisponível no momento.";
  }
  return "Não foi possível gerar o texto agora. Tente novamente em instantes.";
}

export async function handleAssist(request: Request) {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

  const user = await verifyFirebaseIdToken(token);
  if (!user) return json(401, "Faça login novamente.");

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return json(400, "Pedido inválido.");
  }

  const lead = body.lead as unknown as Lead | undefined;
  if (!lead || !lead.name) return json(404, "Empresa não encontrada.");

  if (lead.do_not_contact && MESSAGE_ACTIONS.includes(body.action)) {
    return json(403, "Esta empresa pediu para não ser abordada. Nenhuma mensagem foi gerada.");
  }

  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) {
    return json(500, "Chave da API Gemini não configurada no servidor (GEMINI_API_KEY).");
  }

  const activities = (body.activities ?? []) as Pick<LeadActivity, "kind" | "content" | "created_at">[];
  const settings = (body.settings ?? null) as UserSettings | null;
  const historyText = describeHistory(activities);
  const prompt = buildPrompt(body.action, lead, settings, historyText, body.extra);

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const encoder = new TextEncoder();

  // Plain text stream; a failure is sent as a final line starting with \u0000 so the UI can show it.
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let wrote = false;
      try {
        const responseStream = await ai.models.generateContentStream({
          model: MODEL,
          contents: prompt,
          config: {
            systemInstruction: SYSTEM_PROMPT,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });

        for await (const chunk of responseStream) {
          if (request.signal.aborted) {
            controller.close();
            return;
          }
          const delta = chunk.text;
          if (delta) {
            wrote = true;
            controller.enqueue(encoder.encode(delta));
          }
        }
        if (!wrote) {
          controller.enqueue(encoder.encode("\u0000A IA não retornou texto. Tente outra ação."));
        }
        controller.close();
      } catch (err) {
        if ((err as Error)?.name === "AbortError" || request.signal.aborted) {
          controller.close();
          return;
        }
        console.error("Gemini AI request failed", err);
        controller.enqueue(encoder.encode(`\u0000${friendlyGeminiError(err)}`));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
