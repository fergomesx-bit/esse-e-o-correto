import { useRef, useState } from "react";
import { Copy, ExternalLink, Mail, Save, Square, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { auth } from "@/lib/firebase";
import { createActivity, fetchActivities, fetchUserSettings } from "@/lib/firestore-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { AI_ACTIONS, MESSAGE_ACTIONS, type AiAction } from "@/lib/ai/prompts";
import { whatsappLink, type Lead } from "@/lib/leads";
import { Notice } from "./ui-bits";

const ACTIVITY_KIND: Partial<Record<AiAction, string>> = { whatsapp: "whatsapp", instagram: "instagram", email: "email", followup: "ia" };

export function AiPanel({ lead }: { lead: Lead }) {
  const [action, setAction] = useState<AiAction>("analise");
  const [extra, setExtra] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [doneAction, setDoneAction] = useState<AiAction | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const qc = useQueryClient();

  const blocked = lead.do_not_contact && MESSAGE_ACTIONS.includes(action);

  async function generate() {
    setText("");
    setError(null);
    setRunning(true);
    setDoneAction(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const token = (await auth.currentUser?.getIdToken()) ?? "";
      const [activities, settings] = await Promise.all([
        qc.ensureQueryData({ queryKey: ["activities", lead.id], queryFn: () => fetchActivities(lead.id) }),
        qc.ensureQueryData({ queryKey: ["settings"], queryFn: () => fetchUserSettings() }),
      ]);

      const res = await fetch("/api/ai/assist", {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          leadId: lead.id,
          action,
          extra: extra || undefined,
          lead,
          activities: activities.slice(0, 30).map((a) => ({
            kind: a.kind,
            content: a.content,
            created_at: a.created_at,
          })),
          settings,
        }),
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "Não foi possível gerar o texto.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        const errAt = acc.indexOf("\u0000");
        if (errAt >= 0) {
          setText(acc.slice(0, errAt));
          setError(acc.slice(errAt + 1));
          break;
        }
        setText(acc);
      }
      setDoneAction(action);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  }

  async function saveToHistory() {
    try {
      await createActivity(
        lead.id,
        (doneAction && ACTIVITY_KIND[doneAction]) ?? "ia",
        `[Rascunho do Assistente — ${AI_ACTIONS.find((a) => a.value === doneAction)?.label}]\n${text}`,
      );
      toast.success("Salvo no histórico.");
      qc.invalidateQueries({ queryKey: ["activities", lead.id] });
      qc.invalidateQueries({ queryKey: ["lead", lead.id] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const wa = doneAction === "whatsapp" || doneAction === "followup" ? whatsappLink(lead.whatsapp, text) : null;
  const mail =
    doneAction === "email" && lead.email
      ? (() => {
          const m = text.match(/^\s*Assunto:\s*(.+)\n+([\s\S]*)$/i);
          const subject = m?.[1] ? m[1].trim() : "";
          const body = m?.[2] ? m[2].trim() : text;
          return `mailto:${lead.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        })()
      : null;

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {AI_ACTIONS.map((a) => (
          <button
            key={a.value}
            type="button"
            onClick={() => setAction(a.value)}
            aria-pressed={action === a.value}
            className={cn(
              "rounded-lg border p-3 text-left transition-colors",
              action === a.value ? "border-primary bg-primary-soft" : "bg-card hover:bg-muted",
            )}
          >
            <p className="text-sm font-medium">{a.label}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{a.hint}</p>
          </button>
        ))}
      </div>

      {blocked ? (
        <Notice tone="signal">Esta empresa pediu para não ser abordada. O Assistente não gera mensagens para ela.</Notice>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            maxLength={500}
            placeholder="Instrução opcional (ex.: tom mais descontraído, citar promoção de lançamento)"
          />
          {running ? (
            <Button variant="outline" onClick={() => abortRef.current?.abort()}>
              <Square /> Parar
            </Button>
          ) : (
            <Button onClick={generate}>
              <Wand2 /> Gerar
            </Button>
          )}
        </div>
      )}

      {(text || running || error) && (
        <div className="surface p-4">
          {text ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{text}</p>
          ) : running ? (
            <p className="animate-pulse text-sm text-muted-foreground">Escrevendo com base nos dados da empresa…</p>
          ) : null}
          {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
          {text && !running && (
            <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
              <Button
                size="sm"
                variant="outline"
                onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Copiado."))}
              >
                <Copy /> Copiar
              </Button>
              <Button size="sm" variant="outline" onClick={saveToHistory}>
                <Save /> Salvar no histórico
              </Button>
              {wa && (
                <Button size="sm" variant="outline" asChild>
                  <a href={wa} target="_blank" rel="noreferrer">
                    <ExternalLink /> Abrir no WhatsApp
                  </a>
                </Button>
              )}
              {mail && (
                <Button size="sm" variant="outline" asChild>
                  <a href={mail}>
                    <Mail /> Abrir no e-mail
                  </a>
                </Button>
              )}
            </div>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Nada é enviado automaticamente: revise o texto e envie você mesmo.
      </p>
    </div>
  );
}
