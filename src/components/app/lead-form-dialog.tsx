import { useEffect, useState } from "react";
import { toast } from "sonner";
import { createLead, updateLead } from "@/lib/firestore-data";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { BR_STATES, SEGMENTS, clean, type Lead } from "@/lib/leads";
import { duplicateMessage, useInvalidateLeads } from "@/lib/queries";

const TEXT_FIELDS = [
  "name", "segment", "cnpj", "country", "state", "city", "neighborhood", "postal_code", "address",
  "phone", "whatsapp", "email", "instagram", "facebook", "website", "assignee", "notes", "source_detail",
] as const;
type FormState = Record<(typeof TEXT_FIELDS)[number], string> & { has_google_business: boolean; reviews_count: string };

function toForm(lead?: Lead | null): FormState {
  const f = Object.fromEntries(TEXT_FIELDS.map((k) => [k, (lead?.[k] as string | null) ?? ""])) as unknown as FormState;
  if (!lead) f.country = "Brasil";
  f.has_google_business = lead?.has_google_business ?? false;
  f.reviews_count = lead?.reviews_count?.toString() ?? "";
  return f;
}

export function LeadFormDialog({
  open,
  onOpenChange,
  lead,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  lead?: Lead | null;
  onSaved?: (id: string) => void;
}) {
  const [form, setForm] = useState<FormState>(() => toForm(lead));
  const [saving, setSaving] = useState(false);
  const invalidate = useInvalidateLeads();

  useEffect(() => {
    if (open) setForm(toForm(lead));
  }, [open, lead]);

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!clean(form.name)) return toast.error("Informe o nome da empresa.");
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email.trim())) return toast.error("E-mail inválido.");
    setSaving(true);
    const payload = {
      ...Object.fromEntries(TEXT_FIELDS.map((k) => [k, clean(form[k])])),
      name: form.name.trim(),
      country: clean(form.country) ?? "Brasil",
      has_google_business: form.has_google_business,
      reviews_count: /^\d+$/.test(form.reviews_count.trim()) ? Number(form.reviews_count) : null,
    };
    try {
      const res = lead
        ? await updateLead(lead.id, payload)
        : await createLead({ ...payload, source: "Cadastro manual" });
      toast.success(lead ? "Empresa atualizada." : "Empresa cadastrada.");
      invalidate();
      onOpenChange(false);
      onSaved?.(res.id);
    } catch (err) {
      toast.error(duplicateMessage((err as Error).message));
    } finally {
      setSaving(false);
    }
  }

  const field = (k: keyof FormState, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`f-${k}`}>{label}</Label>
      <Input id={`f-${k}`} value={form[k] as string} onChange={set(k)} {...props} />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{lead ? "Editar empresa" : "Cadastrar empresa"}</DialogTitle>
          <DialogDescription>Preencha só o que você conseguiu confirmar em fontes públicas.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">{field("name", "Nome da empresa *", { required: true })}</div>
            <div className="space-y-1.5">
              <Label>Segmento</Label>
              <Select value={form.segment} onValueChange={(v) => setForm((f) => ({ ...f, segment: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Escolha" />
                </SelectTrigger>
                <SelectContent>
                  {SEGMENTS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {field("cnpj", "CNPJ", { placeholder: "00.000.000/0000-00" })}
          </section>

          <section className="space-y-3">
            <p className="eyebrow">Localização</p>
            <div className="grid gap-4 sm:grid-cols-3">
              {field("country", "País")}
              <div className="space-y-1.5">
                <Label>Estado</Label>
                <Select value={form.state} onValueChange={(v) => setForm((f) => ({ ...f, state: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="UF" />
                  </SelectTrigger>
                  <SelectContent>
                    {BR_STATES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {field("city", "Cidade")}
              {field("neighborhood", "Bairro")}
              {field("postal_code", "CEP")}
              {field("address", "Endereço")}
            </div>
          </section>

          <section className="space-y-3">
            <p className="eyebrow">Canais públicos</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {field("phone", "Telefone")}
              {field("whatsapp", "WhatsApp")}
              {field("email", "E-mail comercial", { type: "email" })}
              {field("website", "Site", { placeholder: "empresa.com.br" })}
              {field("instagram", "Instagram", { placeholder: "@perfil" })}
              {field("facebook", "Facebook")}
              {field("reviews_count", "Nº de avaliações no Google", { inputMode: "numeric" })}
              <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 sm:mt-6">
                <span className="text-sm">Tem perfil no Google Business</span>
                <Switch
                  checked={form.has_google_business}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, has_google_business: v }))}
                />
              </label>
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            {field("assignee", "Responsável pela prospecção")}
            {field("source_detail", "Onde você encontrou", { placeholder: "Ex.: Google Maps, indicação" })}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="f-notes">Observações</Label>
              <Textarea id="f-notes" rows={3} value={form.notes} onChange={set("notes")} />
            </div>
          </section>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
