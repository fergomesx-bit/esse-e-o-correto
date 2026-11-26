import { useState } from "react";
import { FileUp, Download } from "lucide-react";
import { toast } from "sonner";
import { importLeadsToFirestore } from "@/lib/firestore-data";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import {
  IMPORT_FIELDS,
  TEMPLATE_CSV,
  applyMapping,
  downloadText,
  guessMapping,
  parseCsv,
  type ColumnMapping,
} from "@/lib/csv";
import { useInvalidateLeads } from "@/lib/queries";

const NONE = "__none__";
type Parsed = { fileName: string; headers: string[]; rows: Record<string, string>[] };
type Result = { inserted: number; duplicates: number; invalid: number };

export function ImportCsvDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [source, setSource] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const invalidate = useInvalidateLeads();

  function reset() {
    setParsed(null);
    setMapping({});
    setSource("");
    setProgress(null);
    setResult(null);
  }

  async function onFile(file: File) {
    const text = await file.text();
    const { headers, rows } = parseCsv(text);
    if (!headers.length || !rows.length) return toast.error("Não encontramos linhas nesta planilha.");
    setParsed({ fileName: file.name, headers, rows });
    setMapping(guessMapping(headers));
    setSource(file.name.replace(/\.csv$/i, ""));
    setResult(null);
  }

  async function runImport() {
    if (!parsed) return;
    if (!mapping.name) return toast.error("Escolha qual coluna tem o nome da empresa.");
    const rows = applyMapping(parsed.rows, mapping).map((r) => ({
      ...r,
      source: "Importação CSV",
      source_detail: source.trim() || parsed.fileName,
    }));
    const total: Result = { inserted: 0, duplicates: 0, invalid: 0 };
    setProgress(0);
    try {
      for (let i = 0; i < rows.length; i += 500) {
        const r = await importLeadsToFirestore(rows.slice(i, i + 500));
        total.inserted += r.inserted;
        total.duplicates += r.duplicates;
        total.invalid += r.invalid;
        setProgress(Math.min(100, Math.round(((i + 500) / rows.length) * 100)));
      }
      setProgress(null);
      setResult(total);
      invalidate();
    } catch (err) {
      setProgress(null);
      toast.error(`Erro na importação: ${(err as Error).message}`);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importar planilha</DialogTitle>
          <DialogDescription>
            Envie um arquivo CSV (no Excel ou Google Planilhas: Arquivo → Salvar/Baixar como CSV). Empresas com o
            mesmo CNPJ, telefone ou site já cadastrados são ignoradas.
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              {[
                ["Importadas", result.inserted],
                ["Duplicadas ignoradas", result.duplicates],
                ["Sem nome ignoradas", result.invalid],
              ].map(([label, v]) => (
                <div key={label} className="surface p-4">
                  <p className="tabular text-2xl font-semibold">{v}</p>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </div>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              Dica: em “Leads encontrados”, use “Verificar sites” para classificar a presença digital das novas empresas.
            </p>
            <DialogFooter>
              <Button variant="outline" onClick={reset}>
                Importar outra
              </Button>
              <Button onClick={() => onOpenChange(false)}>Concluir</Button>
            </DialogFooter>
          </div>
        ) : !parsed ? (
          <div className="space-y-4">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-muted/50 px-6 py-12 text-center transition-colors hover:bg-muted">
              <FileUp className="size-6 text-primary" />
              <span className="font-medium">Escolher arquivo CSV</span>
              <span className="text-xs text-muted-foreground">Primeira linha com os nomes das colunas</span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
              />
            </label>
            <Button variant="ghost" size="sm" onClick={() => downloadText("modelo-leadhunter.csv", TEMPLATE_CSV)}>
              <Download /> Baixar planilha modelo
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <p className="text-sm">
              <span className="font-medium">{parsed.fileName}</span> ·{" "}
              <span className="tabular">{parsed.rows.length}</span> linhas
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="src">Fonte dos dados</Label>
              <Input id="src" value={source} onChange={(e) => setSource(e.target.value)} placeholder="Ex.: Lista da associação comercial" />
              <p className="text-xs text-muted-foreground">Fica registrado em cada empresa, como pede a LGPD.</p>
            </div>
            <div>
              <p className="eyebrow mb-2">Colunas</p>
              <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                {IMPORT_FIELDS.map((f) => (
                  <div key={f.key} className="flex items-center justify-between gap-2">
                    <span className="text-sm">
                      {f.label}
                      {"required" in f && f.required ? " *" : ""}
                    </span>
                    <Select
                      value={mapping[f.key] ?? NONE}
                      onValueChange={(v) => setMapping((m) => ({ ...m, [f.key]: v === NONE ? undefined : v }))}
                    >
                      <SelectTrigger className="h-8 w-44">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>— não importar —</SelectItem>
                        {parsed.headers.filter(Boolean).map((h) => (
                          <SelectItem key={h} value={h}>
                            {h}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>
            {progress !== null && <Progress value={progress} />}
            <DialogFooter>
              <Button variant="ghost" onClick={reset} disabled={progress !== null}>
                Trocar arquivo
              </Button>
              <Button onClick={runImport} disabled={progress !== null}>
                Importar {parsed.rows.length} linhas
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
